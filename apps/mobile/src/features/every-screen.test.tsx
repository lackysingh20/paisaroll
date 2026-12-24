/** The list of screens that the all-screen checks run over is the one in docs/product/screens.md. */
import { EVERY_SCREEN, NOT_A_SCREEN } from './testing/every-screen';

// The app has no Node types; Jest runs on Node, so these few are declared here.
declare function require(id: 'node:fs'): { readFileSync(path: string, encoding: 'utf8'): string };
declare const __dirname: string;
const { readFileSync } = require('node:fs');

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('./spends/testing/memory-outbox')>(
      './spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);

it('every P-… row of screens.md is listed once, as a screen or with the reason it isn’t one', () => {
  const doc = readFileSync(`${__dirname}/../../../../docs/product/screens.md`, 'utf8');
  const rows = [...doc.matchAll(/^\| (P-\w+) \|/gm)].map((m) => m[1]!);
  expect(rows.length).toBeGreaterThan(70);
  const here = new Set([...EVERY_SCREEN.map((s) => s.id), ...Object.keys(NOT_A_SCREEN)]);
  expect([...here].sort()).toEqual([...new Set(rows)].sort());
  expect(EVERY_SCREEN.filter((s) => s.id in NOT_A_SCREEN)).toEqual([]);
});
