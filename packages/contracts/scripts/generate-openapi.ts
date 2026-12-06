// Writes the OpenAPI 3.1 documents to packages/contracts/openapi/. Run with `pnpm openapi`.
// A test fails if the committed files differ from what this script would write.
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildAppOpenApiDocument } from '../src/index';
import { buildAdminOpenApiDocument } from '../src/admin/index';

export const OUTPUTS = {
  'openapi.json': buildAppOpenApiDocument,
  'admin-openapi.json': buildAdminOpenApiDocument,
} as const;

export const serialise = (doc: unknown) => `${JSON.stringify(doc, null, 2)}\n`;

const outDir = fileURLToPath(new URL('../openapi/', import.meta.url));

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  mkdirSync(outDir, { recursive: true });
  for (const [file, build] of Object.entries(OUTPUTS)) {
    writeFileSync(`${outDir}${file}`, serialise(build()));
    console.warn(`wrote openapi/${file}`);
  }
}
