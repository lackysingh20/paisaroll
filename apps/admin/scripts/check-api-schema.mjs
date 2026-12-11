// Fails when src/api/schema.d.ts is out of date with packages/contracts/openapi/admin-openapi.json.
// Fix: pnpm --filter @paisaroll/admin api:generate
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const root = join(app, '../..');
const out = join(mkdtempSync(join(tmpdir(), 'admin-api-schema-')), 'schema.d.ts');

execFileSync(
  join(app, 'node_modules/.bin/openapi-typescript'),
  [join(root, 'packages/contracts/openapi/admin-openapi.json'), '-o', out],
  { stdio: 'pipe' },
);
execFileSync(
  join(root, 'node_modules/.bin/prettier'),
  ['--config', join(root, '.prettierrc.json'), '--write', out],
  { stdio: 'pipe' },
);

if (readFileSync(out, 'utf8') !== readFileSync(join(app, 'src/api/schema.d.ts'), 'utf8')) {
  console.error('src/api/schema.d.ts is stale. Run: pnpm --filter @paisaroll/admin api:generate');
  process.exit(1);
}
process.stdout.write('Admin API types match admin-openapi.json\n');
