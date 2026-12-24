import type { Breadcrumb, ErrorEvent } from '@sentry/react-native';

/**
 * Crash reports carry no name, number, amount or token, and after sign-in only the internal user
 * id (owner, 2026-12-10; observability.md §5). Ids stay: they are pseudonymous.
 */
const UUID = /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i;

const TEXT_RULES: [RegExp, string][] = [
  [/eyJ[\w-]*\.[\w-]+\.[\w-]+/g, '[token]'],
  [/\bBearer\s+\S+/gi, 'Bearer [token]'],
  [/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[email]'],
  [/₹\s?\d[\d,]*(\.\d+)?/g, '₹[amount]'],
  // Phone numbers, OTPs, amounts and dates; short codes such as HTTP statuses stay.
  [/\d{4,}/g, '[number]'],
];

/**
 * Fields the api's logger never writes (`apps/api/src/core/logger.ts`), dropped by name as a safety
 * net. `scripts/bundle-scrub.mjs` fails if that list grows and this one doesn't.
 */
const HIDDEN_FIELDS = new Set([
  'phone',
  'otp',
  'code',
  'token',
  'accessToken',
  'refreshToken',
  'expoPushToken',
  'pushToken',
  'authorization',
  'cookie',
  'email',
  'name',
  'ip',
  'clientIp',
  'password',
  'fileName',
  'description',
  'narration',
  'note',
  'goalName',
  'billName',
  'salary',
]);
const isHidden = (field: string) => HIDDEN_FIELDS.has(field) || /paise$/i.test(field);

/** The contexts the SDKs fill in themselves. Any other could hold what the app knows. */
const SDK_CONTEXTS = new Set([
  'app',
  'culture',
  'device',
  'gpu',
  'os',
  'ota_updates',
  'react_native_context',
  'runtime',
  'trace',
]);

function withoutHidden<T extends object>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([key]) => !isHidden(key))) as T;
}

export function scrubText(text: string): string {
  return text
    .split(UUID)
    .map((part, i) =>
      i % 2 === 1 ? part : TEXT_RULES.reduce((s, [rule, mask]) => s.replace(rule, mask), part),
    )
    .join('');
}

/** A route template: no query string or fragment, and ids or values in the path masked. */
export function scrubUrl(url: string): string {
  const [, origin = '', path = ''] = /^([a-z][a-z\d+.-]*:\/\/[^/?#]*)?([^?#]*)/i.exec(url) ?? [];
  const template = path
    .split('/')
    .map((segment) => {
      if (UUID.test(segment)) return ':id';
      if (/\d/.test(segment) || segment.length >= 24) return ':value';
      return segment;
    })
    .join('/');
  return origin + template;
}

const str = (value: unknown) => (typeof value === 'string' ? value : undefined);

/** Drops undefined values, so a scrubbed object lists only what it kept. */
function defined<T extends Record<string, unknown>>(value: T): Partial<T> {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as Partial<T>;
}

/** Keeps only the fields we chose: never request or response bodies, labels or params. */
export function scrubBreadcrumb(crumb: Breadcrumb, { release }: { release: boolean }) {
  if (crumb.category === 'console' && release) return null;
  const out: Breadcrumb = defined({
    type: crumb.type,
    category: crumb.category,
    level: crumb.level,
    timestamp: crumb.timestamp,
    message: crumb.message === undefined ? undefined : scrubText(crumb.message),
  });
  const data = crumb.data;
  if (!data) return out;
  if (crumb.type === 'http' || crumb.category === 'fetch' || crumb.category === 'xhr') {
    const url = str(data.url);
    out.data = defined({
      method: str(data.method),
      url: url && scrubUrl(url),
      status_code: typeof data.status_code === 'number' ? data.status_code : undefined,
    });
  } else if (crumb.category === 'navigation') {
    const from = str(data.from);
    const to = str(data.to);
    out.data = defined({ from: from && scrubUrl(from), to: to && scrubUrl(to) });
  }
  return out;
}

/** Sentry's `beforeSend`: the last check before an event leaves the phone. */
export function scrubEvent(event: ErrorEvent): ErrorEvent {
  const out: ErrorEvent = { ...event };
  delete out.extra;
  delete out.server_name;

  const id = event.user?.id;
  if (id === undefined || id === null || id === '') delete out.user;
  else out.user = { id: String(id) };

  if (event.request) {
    out.request = defined({
      url: event.request.url && scrubUrl(event.request.url),
      method: event.request.method,
    });
  }
  if (event.transaction !== undefined) out.transaction = scrubUrl(event.transaction);
  if (event.message !== undefined) out.message = scrubText(event.message);
  if (event.logentry) {
    out.logentry = defined({
      message: event.logentry.message && scrubText(event.logentry.message),
    });
  }
  if (event.exception?.values) {
    out.exception = {
      ...event.exception,
      values: event.exception.values.map(({ mechanism, ...value }) => {
        const { data: _data, ...how } = mechanism ?? { type: 'generic' };
        return {
          ...value,
          ...(value.value === undefined ? {} : { value: scrubText(value.value) }),
          ...(mechanism ? { mechanism: how } : {}),
        };
      }),
    };
  }
  if (event.breadcrumbs) {
    out.breadcrumbs = event.breadcrumbs
      .map((crumb) => scrubBreadcrumb(crumb, { release: true }))
      .filter((crumb) => crumb !== null);
  }
  if (event.tags) {
    out.tags = Object.fromEntries(
      Object.entries(event.tags)
        // The one tag the app sets: an outcome code such as "http_500".
        .filter(([key]) => key === 'code' || !isHidden(key))
        .map(([key, value]) => [key, typeof value === 'string' ? scrubText(value) : value]),
    );
  }
  if (event.contexts) {
    out.contexts = Object.fromEntries(
      Object.entries(event.contexts).filter(([name]) => SDK_CONTEXTS.has(name)),
    );
  }
  // The phone's name, and the per-install ids the native SDKs add.
  if (event.contexts?.device) {
    const { name: _name, id: _id, ...device } = event.contexts.device;
    out.contexts = { ...out.contexts, device: withoutHidden(device) };
  }
  if (event.contexts?.app) {
    const { device_app_hash: _hash, ...app } = event.contexts.app;
    out.contexts = { ...out.contexts, app: withoutHidden(app) };
  }
  return out;
}
