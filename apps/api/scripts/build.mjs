// Bundles each entry file, with every dependency, into dist/<name>.js. The image then needs only
// Node, dist/ and nothing from node_modules. Copies the SQL migrations to dist/migrations.
// `node scripts/build.mjs <dir>` writes there instead of dist/, for a test that runs the bundle.
import { build } from 'esbuild';
import { cpSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const dist = process.argv[2] ?? `${root}dist`;

rmSync(dist, { recursive: true, force: true });

/**
 * Zod exports its messages in 63 languages from its main entry, so a bundler can't drop them: 341 KB
 * that every start compiled. We use none but the English ones it sets by default.
 */
let languagesFound = false;
const englishZodOnly = {
  name: 'english-zod-only',
  setup(b) {
    b.onLoad({ filter: /[\\/]zod[\\/]v4[\\/]locales[\\/]index\.js$/ }, () => {
      languagesFound = true;
      return { contents: "export { default as en } from './en.js';" };
    });
  },
};

await build({
  entryPoints: [
    'server',
    'admin',
    'worker',
    'migrate',
    'jobs',
    'load-seed',
    'bootstrap-admin',
    'rekey-phones',
  ].map((name) => ({
    in: `${root}src/entrypoints/${name}.ts`,
    out: name,
  })),
  outdir: dist,
  bundle: true,
  platform: 'node',
  target: 'node24',
  format: 'esm',
  sourcemap: true,
  legalComments: 'external',
  // pg loads pg-native only when asked to; it is not installed.
  external: ['pg-native'],
  plugins: [englishZodOnly],
  // CommonJS dependencies (pg) call require() for Node built-ins; ESM output needs a real one.
  banner: {
    js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);",
  },
  logLevel: 'warning',
});
if (!languagesFound) throw new Error('Zod moved its languages: update englishZodOnly');

cpSync(
  fileURLToPath(new URL('../../../packages/db/migrations', import.meta.url)),
  `${dist}/migrations`,
  {
    recursive: true,
  },
);

console.warn(
  `built ${process.argv[2] ?? 'dist'}/{server,admin,worker,migrate,jobs,load-seed,bootstrap-admin}.js`,
);
