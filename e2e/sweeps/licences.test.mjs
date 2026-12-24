import assert from 'node:assert/strict';
import test from 'node:test';

import { isAllowed, licenceOf, listed, policy, problems, production, render } from './licences.mjs';

/** The shape pnpm writes: its own version first, then the workspace. */
const LOCKFILE = `---
lockfileVersion: '9.0'

importers:

  .:
    packageManagerDependencies:
      pnpm:
        specifier: 12.0.0
        version: 12.0.0

snapshots:

  pnpm@12.0.0: {}

---
lockfileVersion: '9.0'

importers:

  .:
    devDependencies:
      linter:
        specifier: ^1.0.0
        version: 1.0.0

  apps/api:
    dependencies:
      '@org/db':
        specifier: workspace:*
        version: link:../../packages/db
      '@scope/web':
        specifier: ^2.0.0
        version: 2.1.0(peer@3.0.0)
      old-name:
        specifier: npm:real@^4.0.0
        version: real@4.0.0
    devDependencies:
      tester:
        specifier: ^5.0.0
        version: 5.0.0

packages:

  deep@1.0.0:
    resolution: {integrity: sha512-x}

snapshots:

  '@scope/web@2.1.0(peer@3.0.0)':
    dependencies:
      deep: 1.0.0
      peer: 3.0.0
    optionalDependencies:
      bin-linux: 1.0.0
    transitivePeerDependencies:
      - supports-color

  bin-linux@1.0.0:
    optional: true

  deep@1.0.0:
    dependencies:
      peer: 3.0.0

  linter@1.0.0: {}

  peer@3.0.0: {}

  real@4.0.0: {}

  tester@5.0.0: {}
`;
const DOCS = `# Licences

## Allowed

| Licence | What it asks |
|---|---|
| \`MIT\` | Keep the notice |
| \`ISC\` | Keep the notice |

## Exceptions

| Package | Licence | Why |
|---|---|---|
| \`bin-*\` | \`MPL-2.0\` | Build only |
`;
const installed = new Map([
  ['@scope/web@2.1.0', 'MIT'],
  ['deep@1.0.0', 'ISC'],
  ['peer@3.0.0', 'MIT'],
  ['real@4.0.0', 'MIT'],
]);
const LICENCES = new Map([
  ['@scope/web', new Set(['MIT'])],
  ['bin-linux', new Set(['MPL-2.0'])],
  ['deep', new Set(['ISC'])],
  ['peer', new Set(['MIT'])],
  ['real', new Set(['MIT'])],
]);
const check = (change = {}) =>
  problems({ lockfile: LOCKFILE, notices: render(LICENCES), docs: DOCS, installed, ...change });
const without = (name) => new Map([...LICENCES].filter(([n]) => n !== name));

test('production is every dependency at every depth and platform, and no dev tool', () => {
  assert.deepEqual([...production(LOCKFILE)].sort(), [
    '@scope/web@2.1.0',
    'bin-linux@1.0.0',
    'deep@1.0.0',
    'peer@3.0.0',
    'real@4.0.0',
  ]);
});

test('a complete list with allowed licences passes', () => {
  assert.deepEqual(check(), []);
});

test('a missing entry fails, also one that isn’t installed on this machine', () => {
  assert.deepEqual(check({ notices: render(without('deep')) }), [
    'deep: not in THIRD-PARTY-NOTICES.md',
  ]);
  assert.deepEqual(check({ notices: render(without('bin-linux')) }), [
    'bin-linux: not in THIRD-PARTY-NOTICES.md',
  ]);
});

test('a licence the docs don’t allow fails, whether installed or only listed', () => {
  const gpl = new Map([...installed, ['deep@1.0.0', 'GPL-3.0']]);
  const notices = render(new Map([...LICENCES, ['deep', new Set(['GPL-3.0'])]]));
  assert.match(check({ installed: gpl, notices })[0], /^deep: GPL-3\.0 is not allowed/);
  assert.match(
    check({ docs: DOCS.replace('`bin-*`', '`other`') }).join('\n'),
    /bin-linux: MPL-2\.0/,
  );
});

test('an exception covers only the licence it names', () => {
  const notices = render(new Map([...LICENCES, ['bin-linux', new Set(['GPL-3.0'])]]));
  assert.match(check({ notices })[0], /^bin-linux: GPL-3\.0 is not allowed/);
});

test('a package that changed its licence, one without any, and one that left', () => {
  const changed = new Map([...installed, ['deep@1.0.0', 'MIT']]);
  assert.deepEqual(check({ installed: changed }), ['deep: is MIT, listed as ISC']);
  const none = new Map([...installed, ['deep@1.0.0', licenceOf({ name: 'deep' })]]);
  assert.match(check({ installed: none }).join('\n'), /deep: UNKNOWN is not allowed/);
  const gone = render(new Map([...LICENCES, ['left-behind', new Set(['MIT'])]]));
  assert.match(check({ notices: gone })[0], /^left-behind: .*no longer a production dependency/);
});

test('an unused exception and an empty policy are reported', () => {
  const docs = `${DOCS}| \`nobody\` | \`MPL-2.0\` | x |\n`;
  assert.match(check({ docs })[0], /^nobody: an exception/);
  assert.match(check({ docs: '# Nothing' })[0], /no allowed licences found/);
});

test('SPDX expressions: one side of an OR, every side of an AND', () => {
  const allowed = policy(DOCS).allowed;
  assert.equal(isAllowed('(MIT OR GPL-2.0)', allowed), true);
  assert.equal(isAllowed('MIT AND ISC', allowed), true);
  assert.equal(isAllowed('MIT AND GPL-2.0', allowed), false);
  assert.equal(isAllowed('GPL-2.0', allowed), false);
});

test('old package.json shapes', () => {
  assert.equal(licenceOf({ license: { type: 'MIT' } }), 'MIT');
  assert.equal(licenceOf({ licenses: [{ type: 'MIT' }, { type: 'ISC' }] }), 'MIT OR ISC');
});

test('what --write renders reads back the same, two licences for one name included', () => {
  const two = new Map([['a', new Set(['MIT', 'ISC'])]]);
  assert.deepEqual(listed(render(two)).get('a').sort(), ['ISC', 'MIT']);
});
