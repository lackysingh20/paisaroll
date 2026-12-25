import { resolve } from 'node:path';
import { build, type Rollup } from 'vite';
import { expect, it, vi } from 'vitest';

/**
 * Addresses that packages only name and never load: React's XML namespaces, the page its shortened
 * errors point to, and the router's stand-in base for a relative address.
 */
const NEVER_LOADED = [
  'http://www.w3.org/1998/Math/MathML',
  'http://www.w3.org/1999/xlink',
  'http://www.w3.org/2000/svg',
  'http://www.w3.org/XML/1998/namespace',
  'https://react.dev/errors/',
  'http://localhost',
];

/**
 * security.md §8, "Admin web headers". A page that names no outside address can hold no mixed content,
 * and nothing in it fails under `default-src 'self'` in production only. The headers themselves, and
 * inline code in the page, are in session-security.test.tsx.
 */
it('the console as built loads nothing from another address, and ships no source map', async () => {
  // Vitest sets `test`, which would build React's development version.
  vi.stubEnv('NODE_ENV', 'production');
  const built = (await build({
    root: resolve(import.meta.dirname, '..'),
    logLevel: 'silent',
    build: { write: false },
  })) as Rollup.RollupOutput;
  expect(built.output.map((f) => f.fileName.split('.').pop()).sort()).toEqual([
    'css',
    'html',
    'js',
  ]);
  for (const file of built.output) {
    const text = file.type === 'chunk' ? file.code : String(file.source);
    const named = text.match(/(?:https?|wss?):\/\/[\w.-]+[\w./-]*|url\(["']?\/\/[^)]*/g) ?? [];
    expect(
      named.filter((address) => !NEVER_LOADED.includes(address)),
      file.fileName,
    ).toEqual([]);
    expect(text).not.toContain('sourceMappingURL');
  }
}, 60_000);
