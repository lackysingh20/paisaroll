import { listCycleEntries } from '@paisaroll/contracts';
import { expect, it } from 'vitest';
import { expectContract, useHarness } from '../../support/harness';
import { ev, expense, newUser, push, rs, setUpTracker, takeQuiz } from './helpers';

/** The app sorts this cycle's days by when each entry was saved; an older cycle does the same. */
const h = useHarness();

async function fourEntries() {
  const u = await newUser(h);
  await takeQuiz(u);
  await setUpTracker(u);
  const ids: string[] = [];
  for (let i = 0; i < 4; i += 1) {
    const event = ev.create(h, expense(h, rs(10), { entryDate: '2026-12-02' }));
    expect((await push(h, u, [event])).body.results[0].status).toBe('applied');
    ids.unshift(event.entityId); // newest first
    h.clock.advance(1_000);
  }
  const page = async (query: string) => {
    const res = await u.as('GET', `/cycles/2026-12-01/entries?${query}`);
    expectContract(res, listCycleEntries, 200);
    return {
      ids: res.body.entries.map((e: { id: string }) => e.id) as string[],
      next: encodeURIComponent(String(res.body.nextCursor)),
    };
  };
  const edit = async (id: string) => {
    const res = await push(h, u, [ev.update(h, id, 1, { amountPaise: rs(99) })]);
    expect(res.body.results[0].status).toBe('applied');
  };
  return { ids, page, edit };
}

it('an entry edited between two pages is still in the next page, once', async () => {
  const { ids, page, edit } = await fourEntries();
  const first = await page('limit=2');
  await edit(ids[3]!); // the oldest: not shown yet
  await edit(ids[0]!); // the newest: already shown
  const second = await page(`limit=2&cursor=${first.next}`);
  expect([...first.ids, ...second.ids]).toEqual(ids);
});

it('an edited entry keeps its place in its day', async () => {
  const { ids, page, edit } = await fourEntries();
  await edit(ids[2]!);
  expect((await page('limit=50')).ids).toEqual(ids);
});
