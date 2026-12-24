/**
 * How large a push gets with the longest notes (offline-sync.md §5, §6): a note is at most 40
 * characters, typed or taken from voice text, so a full batch stays far below the server's 256 KB.
 */
import { NOTE_MAX } from '@/features/spends/model/form';

import { MAX_BATCH } from './sync';
import { fakeServer, resetPhones, spend, startPhone } from './testing/sync-harness';

const MAX_PUSH_BYTES = 256 * 1024;
const NOW = Date.parse('2026-12-05T08:00:00.000Z');

const NOTES: [string, string, number][] = [
  ['no note', '', 32],
  ['English', 'a'.repeat(NOTE_MAX), 40],
  ['Hindi', 'क'.repeat(NOTE_MAX), 48],
  ['emoji', '🍛'.repeat(NOTE_MAX / 2), 40],
  // JSON writes each of these with six characters.
  ['the worst case', '\u0001'.repeat(NOTE_MAX), 64],
];

it.each(NOTES)('a full batch, %s: at most a quarter of the limit', async (_, note, kilobytes) => {
  await resetPhones();
  const server = fakeServer({ now: () => NOW });
  const sizes: number[] = [];
  const phone = await startPhone({
    server: {
      fetch: async (request) => {
        if (request.method === 'POST') sizes.push((await request.clone().arrayBuffer()).byteLength);
        return server.fetch(request);
      },
    },
    now: () => NOW,
    wait: () => undefined,
  });
  expect(note.length).toBeLessThanOrEqual(NOTE_MAX);
  for (let n = 0; n < MAX_BATCH + 1; n += 1) {
    const { id } = phone.store.createEntry({ ...spend(100_000_000), ...(note ? { note } : {}) });
    // Edits before the first send fold into it: the payload doesn't grow with them (§6).
    for (let edit = 0; edit < 3; edit += 1)
      phone.store.updateEntry(id, { amountPaise: 99_999_900 });
  }
  expect(await phone.drain()).toEqual({ state: 'done' });
  expect(sizes).toHaveLength(2);
  expect(sizes[0]).toBeLessThan(kilobytes * 1024);
  expect(sizes[0]).toBeLessThanOrEqual(MAX_PUSH_BYTES / 4);
  expect(sizes[1]).toBeLessThan(sizes[0]! / 50); // the one left over
  phone.kill();
});
