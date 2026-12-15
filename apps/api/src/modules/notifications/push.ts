import type { AppEnv } from '../../core/env';

/**
 * Expo Push (FCM and APNs) behind an adapter (notifications.md §4; architecture §4.4), on `fetch`
 * only. A ticket comes back per message; Expo's receipts arrive later and say whether the phone's
 * service took it. `DeviceNotRegistered` on either means the token is dead.
 */
export interface PushMessage {
  /** The active device's Expo push token. */
  to: string;
  title?: string;
  body: string;
  /** IDs and the deep link only (§4.5). */
  data: Record<string, string>;
}

/** Expo's error code only: its message repeats the token, so it is never kept or logged. */
export type PushTicket = { status: 'ok'; id: string } | { status: 'error'; error: string };
export type PushReceipt = { status: 'ok' } | { status: 'error'; error: string };

export interface PushSender {
  /** One ticket per message, in order. */
  send(messages: readonly PushMessage[]): Promise<PushTicket[]>;
  receipts(ticketIds: readonly string[]): Promise<Map<string, PushReceipt>>;
}

export class PushProviderError extends Error {
  override name = 'PushProviderError';
}

/** Records messages instead of sending them. Refuses to exist outside local and test. */
export class TestPushSender implements PushSender {
  readonly sent: PushMessage[] = [];
  /** Tokens whose ticket says DeviceNotRegistered. */
  readonly deadTokens = new Set<string>();
  /** Ticket id → the receipt's error code. */
  readonly receiptErrors = new Map<string, string>();
  private seq = 0;

  constructor(appEnv: AppEnv) {
    if (appEnv !== 'local' && appEnv !== 'test') {
      throw new Error(`The test push adapter is refused when APP_ENV is ${appEnv}`);
    }
  }

  async send(messages: readonly PushMessage[]): Promise<PushTicket[]> {
    this.sent.push(...messages);
    return messages.map((m) => {
      if (this.deadTokens.has(m.to)) return { status: 'error', error: 'DeviceNotRegistered' };
      this.seq += 1;
      return { status: 'ok', id: `test-ticket-${this.seq}` };
    });
  }

  async receipts(ticketIds: readonly string[]) {
    return new Map<string, PushReceipt>(
      ticketIds.map((id) => {
        const error = this.receiptErrors.get(id);
        return [id, error ? { status: 'error', error } : { status: 'ok' }];
      }),
    );
  }
}

const SEND_URL = 'https://exp.host/--/api/v2/push/send';
const RECEIPTS_URL = 'https://exp.host/--/api/v2/push/getReceipts';
/** Expo's limits per request. */
const MESSAGES_PER_REQUEST = 100;
const RECEIPTS_PER_REQUEST = 1000;
const TIMEOUT_MS = 5000;

type ExpoResult = { status?: string; id?: string; details?: { error?: string } };

function chunks<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

function errorCode(result: ExpoResult | undefined) {
  return result?.details?.error ?? 'unknown';
}

export function createExpoPushSender(
  config: { accessToken?: string | undefined },
  fetchFn: typeof fetch = fetch,
): PushSender {
  async function post(url: string, body: unknown): Promise<unknown> {
    const res = await fetchFn(url, {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'accept-encoding': 'gzip, deflate',
        'content-type': 'application/json',
        ...(config.accessToken ? { authorization: `Bearer ${config.accessToken}` } : {}),
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new PushProviderError(`expo: status ${res.status}`);
    return ((await res.json()) as { data?: unknown }).data;
  }

  return {
    async send(messages) {
      const tickets: PushTicket[] = [];
      for (const chunk of chunks(messages, MESSAGES_PER_REQUEST)) {
        const data = await post(SEND_URL, chunk);
        if (!Array.isArray(data) || data.length !== chunk.length) {
          const got = Array.isArray(data) ? data.length : 0;
          throw new PushProviderError(`expo: ${got} tickets for ${chunk.length} messages`);
        }
        for (const t of data as ExpoResult[]) {
          tickets.push(
            t.status === 'ok' && t.id
              ? { status: 'ok', id: t.id }
              : { status: 'error', error: errorCode(t) },
          );
        }
      }
      return tickets;
    },

    async receipts(ticketIds) {
      const out = new Map<string, PushReceipt>();
      for (const chunk of chunks(ticketIds, RECEIPTS_PER_REQUEST)) {
        const data = ((await post(RECEIPTS_URL, { ids: chunk })) ?? {}) as Record<
          string,
          ExpoResult
        >;
        for (const [id, r] of Object.entries(data)) {
          out.set(
            id,
            r.status === 'ok' ? { status: 'ok' } : { status: 'error', error: errorCode(r) },
          );
        }
      }
      return out;
    },
  };
}

/** The test adapter in local and test unless live is asked for; the live one otherwise. */
export function createPushSender(
  config: { appEnv: AppEnv; providers: 'test' | 'live'; accessToken?: string | undefined },
  fetchFn: typeof fetch = fetch,
): PushSender {
  return config.providers === 'test'
    ? new TestPushSender(config.appEnv)
    : createExpoPushSender({ accessToken: config.accessToken }, fetchFn);
}
