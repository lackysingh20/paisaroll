/**
 * What the app loads before its first screen, from a release bundle run in Node (docs/qa/start-time.md):
 *   pnpm --filter @paisaroll/mobile start-time [bundle.js]
 * The bundle must be plain JavaScript with its source map (`expo export --no-bytecode --no-minify
 * --source-maps`); without an argument it is made first.
 */
const { execFileSync } = require('node:child_process');
const { mkdtempSync, readdirSync, readFileSync } = require('node:fs');
const { SourceMap } = require('node:module');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { runInThisContext } = require('node:vm');
const { installPhone } = require('./phone.cjs');

const print = (line) => process.stdout.write(`${line}\n`);

function exportBundle() {
  const out = mkdtempSync(join(tmpdir(), 'start-time-'));
  const args = ['--platform', 'android', '--no-bytecode', '--no-minify', '--source-maps'];
  execFileSync('npx', ['expo', 'export', '--output-dir', out, ...args], { stdio: 'inherit' });
  const dir = join(out, '_expo/static/js/android');
  return join(
    dir,
    readdirSync(dir).find((f) => f.endsWith('.js')),
  );
}

/** Each module's file and size, from the line its `__d(` starts on. */
function modulesOf(source, map) {
  const lines = source.split('\n');
  const modules = new Map();
  let from = -1;
  lines.forEach((line, i) => {
    if (line.startsWith('__d(')) from = i;
    const end = from >= 0 && /^\},(\d+),\[/.exec(line);
    if (!end) return;
    let file = 'made by the build';
    find: for (let l = from; l <= i; l++) {
      for (const column of [0, 2, 4, 6, 10]) {
        const { originalSource } = map.findEntry(l, column);
        if (!originalSource || originalSource.includes('require-')) continue;
        file = originalSource;
        break find;
      }
    }
    modules.set(Number(end[1]), { file, bytes: lines.slice(from, i + 1).join('\n').length });
    from = -1;
  });
  return modules;
}

/** The npm package, or the folder of our own code. */
function groupOf(file) {
  const packages = [...file.matchAll(/node_modules\/((?:@[^/]+\/)?[^/]+)/g)].map((m) => m[1]);
  const name = packages.filter((p) => p !== '.pnpm').at(-1);
  return name ?? /(apps\/mobile\/src|packages\/[^/]+)/.exec(file)?.[1] ?? file;
}

const bundle = process.argv[2] ?? exportBundle();
const source = readFileSync(bundle, 'utf8');
const modules = modulesOf(source, new SourceMap(JSON.parse(readFileSync(`${bundle}.map`, 'utf8'))));

// Metro defines every module with `__d(factory, id, dependencies)`: time each factory's first run.
const loaded = [];
const running = [];
let define;
const clock = () => Number(process.hrtime.bigint()) / 1e6;
Object.defineProperty(globalThis, '__d', {
  configurable: true,
  set: (value) => (define = value),
  get: () =>
    define &&
    ((factory, id, ...rest) =>
      define(
        function (...args) {
          const load = { id, inside: 0 };
          loaded.push(load);
          running.push(load);
          const start = clock();
          try {
            return factory.apply(this, args);
          } finally {
            const ms = clock() - start;
            running.pop();
            load.ms = ms - load.inside;
            if (running.length) running.at(-1).inside += ms;
          }
        },
        id,
        ...rest,
      )),
});

const draws = [];
const textsOf = (n) => [n.props?.text, ...n.children.flatMap(textsOf)].filter(Boolean);
const nitroVersion = require('react-native-nitro-modules/package.json').version;
const exit = process.exit.bind(process);
const wait = setTimeout;
const phone = installPhone({
  nitroVersion,
  onDraw: (nodes) => draws.push({ after: loaded.length, texts: nodes.flatMap(textsOf) }),
});
process.on('uncaughtException', (error) => phone.errors.push(error));
process.on('unhandledRejection', (error) => phone.errors.push(error));

runInThisContext(source, { filename: bundle });
const beforeStart = loaded.length;
phone.start();
wait(() => {
  const shown = draws.filter((d) => d.texts.length > 0).at(-1);
  if (!shown) {
    print(`No screen was drawn. ${phone.errors.map((e) => e.stack ?? e).join('\n')}`);
    exit(1);
  }
  const before = loaded.slice(0, shown.after);
  const groups = new Map();
  for (const { id, ms } of before) {
    const { file, bytes } = modules.get(id) ?? { file: 'made by the build', bytes: 0 };
    const group = groups.get(groupOf(file)) ?? { modules: 0, bytes: 0, ms: 0 };
    groups.set(groupOf(file), {
      modules: group.modules + 1,
      bytes: group.bytes + bytes,
      ms: group.ms + (ms || 0),
    });
  }
  const total = [...groups.values()].reduce((t, x) => ({
    bytes: t.bytes + x.bytes,
    ms: t.ms + x.ms,
  }));
  print(`First screen: ${shown.texts.slice(0, 4).join(' | ')}`);
  print(
    `Modules loaded before it: ${before.length} of ${modules.size} (${beforeStart} before the app starts)`,
  );
  print(
    `Their source: ${(total.bytes / 1024).toFixed(0)} KB; loading them: ${total.ms.toFixed(0)} ms in Node`,
  );
  const row = (name, x) =>
    print(
      `${String(x.modules).padStart(5)} ${(x.bytes / 1024).toFixed(0).padStart(6)} KB ${x.ms.toFixed(1).padStart(6)} ms  ${name}`,
    );
  [...groups]
    .sort((a, b) => b[1].bytes - a[1].bytes)
    .slice(0, 25)
    .forEach(([name, x]) => row(name, x));
  exit(0);
}, 4_000);
