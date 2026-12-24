/**
 * Proves on the exported bundle, not the source, that a crash report carries nothing the api's
 * logger hides (observability.md §5). It takes the options the bundle gives Sentry, plants a marked
 * value for every hidden field in every part of an event, sends it through Sentry's own client with
 * a fake transport, and looks for the marks in what would leave the phone.
 * Usage: node scripts/bundle-scrub.mjs <expo export dir made with --no-bytecode>
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import vm from 'node:vm';

const require = createRequire(import.meta.url);
const fromSentry = createRequire(require.resolve('@sentry/react-native/package.json'));
const LOGGER = new URL('../../api/src/core/logger.ts', import.meta.url);

/** The fields the api's logger never writes. */
export function hiddenFields(source = readFileSync(LOGGER, 'utf8')) {
  const list = /const SECRET_FIELDS = \[([\s\S]*?)\];/.exec(source)?.[1] ?? '';
  return [...list.replace(/\/\/.*$/gm, '').matchAll(/'(\w+)'/g)].map((m) => m[1]);
}

/** The options the bundle passes to Sentry.init, by running only its crash-reporting modules. */
export function sentryOptions(code) {
  const modules = new Map();
  const define = (factory, id, deps) => modules.set(id, { factory, deps });
  // The bundle is a prelude, one __d(…) per module, then the calls that start the app.
  const start = code.indexOf('__d(');
  const end = code.lastIndexOf('\n__r(');
  const context = vm.createContext({ console });
  context.globalThis = context;
  context.__d = define;
  const firstRun = code.slice(start).search(/\n__r\(/);
  vm.runInContext(code.slice(start, firstRun < 0 ? end : start + firstRun), context);

  const text = (id) => String(modules.get(id)?.factory);
  const entry = [...modules.keys()].filter((id) => text(id).includes('NoInstallId'));
  if (entry.length !== 1) throw new Error(`found ${entry.length} crash-reporting modules, not 1`);

  let options;
  const sentry = { init: (o) => (options = o), setUser() {}, captureMessage() {} };
  const load = (id) => {
    if (id !== entry[0] && !text(id).includes('[token]')) return sentry;
    const { factory, deps } = modules.get(id);
    const module = { exports: {} };
    const all = (x) => (load(x).__esModule ? load(x) : { default: load(x), ...load(x) });
    const byDefault = (x) => (load(x).__esModule ? load(x).default : load(x));
    factory(context, load, byDefault, all, module, module.exports, deps);
    return module.exports;
  };
  context.__DEV__ = false;
  const exported = load(entry[0]);
  exported.startCrashReporting('https://key@o1.ingest.de.sentry.io/1');
  if (!options) throw new Error('the bundle never called Sentry.init');
  return options;
}

const USER = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';

/** Everything Sentry's client would send for one error with a marked value everywhere. */
export async function sentFor(options, fields) {
  const { ServerRuntimeClient, Scope, createTransport } = fromSentry('@sentry/core');
  const sent = [];
  const client = new ServerRuntimeClient({
    ...options,
    integrations: options.integrations([]),
    stackParser: () => [],
    transport: (o) =>
      createTransport(o, async (request) => {
        sent.push(
          typeof request.body === 'string' ? request.body : new TextDecoder().decode(request.body),
        );
        return {};
      }),
  });
  client.init();
  const marks = [];
  const plant = (place) =>
    Object.fromEntries(
      fields.map((field) => {
        const mark = `leak~${place}~${field}~`;
        marks.push(mark);
        return [field, mark];
      }),
    );
  const scope = new Scope();
  scope.setUser({ id: USER, ...plant('user') });
  scope.setExtras({ ...plant('extra'), body: plant('extra.body') });
  // `code` is the one tag the app sets itself, an outcome such as "http_500"; the logger keeps it too.
  scope.setTags(Object.fromEntries(Object.entries(plant('tags')).filter(([k]) => k !== 'code')));
  scope.setContext('state', { ...plant('context'), nested: plant('context.nested') });
  scope.setContext('device', { model: 'Pixel 7', ...plant('context.device') });
  scope.setTransactionName('/goals/leak~transaction~1~');
  marks.push('leak~transaction~1~');
  scope.addBreadcrumb({ category: 'fetch', type: 'http', data: plant('breadcrumb.http') });
  scope.addBreadcrumb({ category: 'ui.touch', data: plant('breadcrumb.ui') });
  scope.addBreadcrumb({ category: 'console', message: 'leak~console~', data: plant('console') });
  marks.push('leak~console~');
  scope.addEventProcessor((event) => {
    event.request = {
      url: 'https://api.paisaroll.com/goals?q=leak~query~',
      method: 'POST',
      data: plant('request.body'),
      headers: plant('request.headers'),
      cookies: plant('request.cookies'),
      query_string: 'q=leak~query~',
    };
    for (const value of event.exception?.values ?? []) {
      value.mechanism = { type: 'generic', handled: true, data: plant('mechanism') };
    }
    return event;
  });
  marks.push('leak~query~');
  const error = Object.assign(new Error('Request to +919876543210 by asha@example.com failed'), {
    response: plant('error'),
  });
  marks.push('9876543210', 'asha@example.com');
  client.captureException(error, {}, scope);
  await client.flush(2000);
  const body = sent.join('\n');
  return { body, leaks: marks.filter((mark) => body.includes(mark)) };
}

export async function check(dir) {
  const js = join(dir, '_expo/static/js');
  const files = existsSync(js)
    ? readdirSync(js).flatMap((p) => readdirSync(join(js, p)).map((f) => join(js, p, f)))
    : [];
  const bundle = files.find((f) => f.endsWith('.js'));
  if (!bundle) return { ok: false, lines: [`no JavaScript bundle in ${js}; export --no-bytecode`] };
  const fields = hiddenFields();
  const { body, leaks } = await sentFor(sentryOptions(readFileSync(bundle, 'utf8')), fields);
  // An empty report would pass by saying nothing.
  if (!body.includes(USER) || !body.includes('Request to')) {
    return { ok: false, lines: ['the test error was not sent, so this proves nothing'] };
  }
  return leaks.length > 0
    ? { ok: false, lines: [`${leaks.length} values would be sent: ${leaks.join(', ')}`] }
    : { ok: true, lines: [`${fields.length} hidden fields, none in what is sent`] };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { ok, lines } = await check(process.argv[2] ?? '');
  for (const line of lines) process.stdout.write(`bundle-scrub: ${line}\n`);
  process.exit(ok ? 0 : 1);
}
