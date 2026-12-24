import { listCycleEntries, pullEntries, pushEntries } from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { expectContract, useHarness } from '../../support/harness';
import {
  ev,
  expense,
  insertEntry,
  newUser,
  push,
  rs,
  setUpTracker,
  takeQuiz,
  type User,
} from './helpers';

const h = useHarness();
const DAY = 86_400_000;

async function trackedUser() {
  const u = await newUser(h);
  await takeQuiz(u);
  await setUpTracker(u);
  return u;
}

async function pushOk(u: User, events: unknown[], opts?: Parameters<typeof push>[3]) {
  const res = await push(h, u, events, opts);
  expectContract(res, pushEntries, 200);
  return res.body;
}

async function pull(u: User, cursor?: string, limit?: number) {
  const q = new URLSearchParams();
  if (cursor) q.set('cursor', cursor);
  if (limit) q.set('limit', String(limit));
  const res = await u.as('GET', `/entries${q.size ? `?${q}` : ''}`);
  expectContract(res, pullEntries, 200);
  return res.body;
}

const entryRows = (userId: string) =>
  h.db.select().from(schema.entries).where(eq(schema.entries.userId, userId));

describe('push and pull (offline-sync.md §6–§8)', () => {
  it('stores a create once: a replay answers duplicate with the same entity (scenario 1)', async () => {
    const u = await trackedUser();
    const create = ev.create(h, expense(h, rs(240), { note: 'lunch' }));
    const first = await pushOk(u, [create]);
    expect(first.results[0]).toMatchObject({
      eventId: create.eventId,
      status: 'applied',
      entity: { id: create.entityId, version: 1 },
    });
    const again = await pushOk(u, [create]);
    expect(again.results[0]).toEqual({ ...first.results[0], status: 'duplicate' });
    expect(await entryRows(u.id)).toHaveLength(1);

    const page = await pull(u);
    expect(page).toMatchObject({ hasMore: false, syncEpoch: 1 });
    expect(page.changes).toEqual([
      expect.objectContaining({
        id: create.entityId,
        deleted: false,
        type: 'expense',
        amountPaise: rs(240),
        category: 'food',
        note: 'lunch',
        source: 'manual',
        entryDate: '2026-12-06',
      }),
    ]);
  });

  it('merges edits field by field in arrival order, whatever the base version (§8)', async () => {
    const u = await trackedUser();
    const create = ev.create(h, expense(h, rs(240)));
    await pushOk(u, [create]);
    const res = await pushOk(u, [
      ev.update(h, create.entityId, 1, { amountPaise: rs(250) }),
      ev.update(h, create.entityId, 1, { note: 'dinner', category: 'eating_out' }),
    ]);
    expect(res.results.map((r: { entity: { version: number } }) => r.entity.version)).toEqual([
      2, 3,
    ]);
    const [row] = await entryRows(u.id);
    expect(row).toMatchObject({
      amountPaise: rs(250),
      note: 'dinner',
      category: 'eating_out',
      version: 3,
    });
  });

  it('turns a delete into a tombstone; later edits and deletes find it gone (scenarios 4, 5)', async () => {
    const u = await trackedUser();
    const create = ev.create(h, expense(h, rs(100)));
    const first = await pushOk(u, [create]);
    const cursor = (await pull(u)).nextCursor;
    const res = await pushOk(u, [
      ev.update(h, create.entityId, 1, { amountPaise: rs(120) }),
      ev.remove(h, create.entityId, 2),
      ev.update(h, create.entityId, 2, { note: 'late' }),
      ev.remove(h, create.entityId, 2),
    ]);
    expect(res.results.map((r: { status: string }) => r.status)).toEqual([
      'applied',
      'applied',
      'gone',
      'gone',
    ]);
    const page = await pull(u, cursor);
    expect(page.changes).toEqual([
      {
        id: create.entityId,
        version: 3,
        changeSeq: expect.any(Number),
        deleted: true,
      },
    ]);
    expect(page.changes[0].changeSeq).toBeGreaterThan(first.results[0].entity.changeSeq);
  });

  it('rejects one bad event and applies the rest of the batch (scenario 18)', async () => {
    const u = await trackedUser();
    const taken = ev.create(h, expense(h, rs(50)));
    await pushOk(u, [taken]);
    const batch = [
      ev.create(h, expense(h, rs(10))),
      ev.create(h, expense(h, rs(10), { entryDate: '2026-12-07' })),
      ev.create(h, {
        type: 'income',
        amountPaise: rs(10),
        incomeKind: 'refund',
        entryDate: '2026-12-06',
        source: 'manual',
      }),
      ev.create(h, expense(h, rs(10)), taken.entityId),
      ev.create(h, expense(h, rs(10))),
    ];
    const res = await pushOk(u, batch);
    expect(res.results).toEqual([
      expect.objectContaining({ status: 'applied' }),
      { eventId: batch[1]!.eventId, status: 'rejected', code: 'entry_date_in_future' },
      { eventId: batch[2]!.eventId, status: 'rejected', code: 'invalid_entry' },
      { eventId: batch[3]!.eventId, status: 'rejected', code: 'id_conflict' },
      expect.objectContaining({ status: 'applied' }),
    ]);
    // A rejected event replayed answers the same.
    const replay = await pushOk(u, [batch[1]]);
    expect(replay.results[0]).toEqual(res.results[1]);
    expect(await entryRows(u.id)).toHaveLength(3);
  });

  it('rejects entries before tracker setup', async () => {
    const u = await newUser(h);
    const res = await pushOk(u, [ev.create(h, expense(h, rs(10)))]);
    expect(res.results[0]).toMatchObject({ status: 'rejected', code: 'tracker_not_set_up' });
  });

  it('refuses another install (403) and oversized batches (413); a bad event is rejected alone', async () => {
    const u = await trackedUser();
    const other = await push(h, u, [ev.create(h, expense(h, rs(10)))], { deviceId: randomUUID() });
    expectContract(other, pushEntries, 403);
    expect(other.body.error.code).toBe('device_mismatch');

    const many = Array.from({ length: 101 }, () => ev.create(h, expense(h, rs(10))));
    const big = await push(h, u, many);
    expectContract(big, pushEntries, 413);
    expect(big.body.error.code).toBe('batch_too_large');

    // Conflict-log 107 G9 (owner approved this expectation's change): an event that fails the
    // contract is rejected on its own with invalid_entry, not the whole batch with 400.
    for (const bad of [
      expense(h, rs(10), { source: 'statement' }),
      expense(h, 0),
      expense(h, 100_000_001),
    ]) {
      const res = await push(h, u, [ev.create(h, bad)]);
      expectContract(res, pushEntries, 200);
      expect(res.body.results[0]).toMatchObject({ status: 'rejected', code: 'invalid_entry' });
    }
    expect(await entryRows(u.id)).toHaveLength(0);
  });

  it('G9, scenario 18: one bad event in a batch is rejected; the others apply, in order', async () => {
    const u = await trackedUser();
    const good1 = ev.create(h, expense(h, rs(10)));
    const bad = ev.create(h, expense(h, 0));
    const good2 = ev.create(h, expense(h, rs(20)));
    const res = await push(h, u, [good1, bad, good2]);
    expectContract(res, pushEntries, 200);
    expect(
      res.body.results.map((r: { eventId: string; status: string }) => [r.eventId, r.status]),
    ).toEqual([
      [good1.eventId, 'applied'],
      [bad.eventId, 'rejected'],
      [good2.eventId, 'applied'],
    ]);
    expect(await entryRows(u.id)).toHaveLength(2);
  });

  it('G9: a body whose envelope or an event id is broken is still refused whole (400)', async () => {
    const u = await trackedUser();
    const noId = { ...ev.create(h, expense(h, 0)), eventId: 'not-a-uuid' };
    expectContract(await push(h, u, [noId]), pushEntries, 400);
  });

  it('keeps server-made entries read-only; statement entries take corrections only (§8)', async () => {
    const u = await trackedUser();
    const salary = await insertEntry(h, u.id, {
      type: 'salary',
      amountPaise: rs(50_000),
      entryDate: '2026-12-01',
    });
    await h.db
      .update(schema.entries)
      .set({ source: 'system' })
      .where(eq(schema.entries.id, salary.id));
    const statement = await insertEntry(h, u.id, { amountPaise: rs(300), entryDate: '2026-12-02' });
    await h.db
      .update(schema.entries)
      .set({ source: 'statement' })
      .where(eq(schema.entries.id, statement.id));

    const res = await pushOk(u, [
      ev.update(h, salary.id, 1, { amountPaise: rs(1) }),
      ev.remove(h, salary.id, 1),
      ev.update(h, statement.id, 1, { amountPaise: rs(350), category: 'shopping' }),
      ev.update(h, statement.id, 2, { entryDate: '2026-12-03' }),
    ]);
    expect(res.results.map((r: { status: string; code?: string }) => r.code ?? r.status)).toEqual([
      'read_only_entry',
      'read_only_entry',
      'applied',
      'read_only_entry',
    ]);
  });

  it("never lets one user touch or see another's entries", async () => {
    const a = await trackedUser();
    const b = await trackedUser();
    const create = ev.create(h, expense(h, rs(70)));
    await pushOk(a, [create]);
    const res = await pushOk(b, [
      ev.update(h, create.entityId, 1, { amountPaise: rs(1) }),
      ev.remove(h, create.entityId, 1),
      ev.create(h, expense(h, rs(1)), create.entityId),
    ]);
    expect(res.results.map((r: { code: string }) => r.code)).toEqual([
      'invalid_entry',
      'invalid_entry',
      'id_conflict',
    ]);
    // Replaying another user's event id is refused too, and changes nothing.
    const stolen = await pushOk(b, [create]);
    expect(stolen.results[0]).toMatchObject({ status: 'rejected', code: 'id_conflict' });
    expect((await pull(b)).changes).toEqual([]);
    expect((await entryRows(a.id))[0]).toMatchObject({ amountPaise: rs(70), deleted: false });
  });
});

describe('entry-date window (offline-sync.md §9; CL 63)', () => {
  it('takes the cycle that just closed for 7 days after its close, and nothing older', async () => {
    const u = await trackedUser(); // salary day 1, today 6 Dec
    const res = await pushOk(u, [
      ev.create(h, expense(h, rs(10), { entryDate: '2026-11-28' })),
      ev.create(h, expense(h, rs(10), { entryDate: '2026-11-01' })),
      ev.create(h, expense(h, rs(10), { entryDate: '2026-10-31' })),
    ]);
    expect(res.results.map((r: { status: string; code?: string }) => r.code ?? r.status)).toEqual([
      'applied',
      'applied',
      'cycle_closed',
    ]);

    const nov28 = () => ev.create(h, expense(h, rs(10), { entryDate: '2026-11-28' }));
    h.clock.set('2026-12-07T18:00:00.000Z'); // 23:30 IST on 7 Dec: the last late-entry day
    await u.renew();
    expect((await pushOk(u, [nov28()])).results[0]).toMatchObject({ status: 'applied' });
    h.clock.set('2026-12-07T18:31:00.000Z'); // 00:01 IST on 8 Dec
    await u.renew();
    const late = await pushOk(u, [nov28()]);
    expect(late.results[0]).toMatchObject({ status: 'rejected', code: 'cycle_closed' });
  });
});

describe('clock correction (offline-sync.md §9)', () => {
  it('shifts the save time by the device clock skew (scenario 8)', async () => {
    const u = await trackedUser();
    const now = h.clock.now();
    const fast = new Date(now.getTime() + DAY);
    const savedAt = new Date(fast.getTime() - 5 * 60_000);
    const create = ev.create(h, expense(h, rs(10)), randomUUID(), savedAt);
    await pushOk(u, [create], { clientTime: fast });
    const [row] = await entryRows(u.id);
    expect(row!.occurredAt.toISOString()).toBe(savedAt.toISOString());
    expect(row!.occurredAtCorrected.toISOString()).toBe(
      new Date(now.getTime() - 5 * 60_000).toISOString(),
    );
  });
});

describe('pull cursor (offline-sync.md §7, §13)', () => {
  it('pages in change order and sees every change exactly once', async () => {
    const u = await trackedUser();
    const creates = Array.from({ length: 5 }, (_, i) => ev.create(h, expense(h, rs(10 + i))));
    await pushOk(u, creates);
    const seen: string[] = [];
    let cursor: string | undefined;
    for (let more = true; more;) {
      const page = await pull(u, cursor, 2);
      seen.push(...page.changes.map((c: { id: string }) => c.id));
      cursor = page.nextCursor;
      more = page.hasMore;
    }
    expect(seen).toEqual(creates.map((c) => c.entityId));
    expect((await pull(u, cursor)).changes).toEqual([]);
  });

  it('starts a first sync from the previous cycle', async () => {
    const u = await trackedUser();
    await insertEntry(h, u.id, { amountPaise: rs(10), entryDate: '2026-10-15' });
    const nov = await insertEntry(h, u.id, { amountPaise: rs(10), entryDate: '2026-11-20' });
    const first = await pull(u);
    expect(first.changes.map((c: { id: string }) => c.id)).toEqual([nov.id]);
    expect(first.windowStart).toBe('2026-11-01');
    // The cursor carries on after everything committed, so the old row isn't sent later either.
    const next = await pull(u, first.nextCursor);
    expect(next.changes).toEqual([]);
    expect(next.windowStart).toBeNull();
  });

  it('answers 410 for another sync epoch or a cursor past the tombstone horizon, 400 for junk', async () => {
    const u = await trackedUser();
    const { nextCursor } = await pull(u);
    const junk = await u.as('GET', '/entries?cursor=not-a-cursor');
    expectContract(junk, pullEntries, 400);

    await h.pool.query(`update app_config set values = values || '{"sync_epoch": 2}'::jsonb`);
    const epoch = await u.as('GET', `/entries?cursor=${nextCursor}`);
    expectContract(epoch, pullEntries, 410);
    expect(epoch.body.error.code).toBe('cursor_expired');

    const fresh = await pull(u);
    expect(fresh.syncEpoch).toBe(2);
    h.clock.advance(91 * DAY);
    await u.renew();
    const old = await u.as('GET', `/entries?cursor=${fresh.nextCursor}`);
    expectContract(old, pullEntries, 410);
  });

  it('serialises concurrent pushes for one user; the cursor misses nothing (scenario 6)', async () => {
    const u = await trackedUser();
    const batches = Array.from({ length: 4 }, () =>
      Array.from({ length: 5 }, () => ev.create(h, expense(h, rs(10)))),
    );
    const seen = new Set<string>();
    let cursor = (await pull(u)).nextCursor;
    const drain = async () => {
      for (let more = true; more;) {
        const page = await pull(u, cursor, 3);
        for (const c of page.changes) seen.add(c.id);
        cursor = page.nextCursor;
        more = page.hasMore;
      }
    };
    await Promise.all([...batches.map((b) => pushOk(u, b)), drain(), drain()]);
    await drain();
    const all = batches.flat().map((e) => e.entityId);
    expect(all.every((id) => seen.has(id))).toBe(true);
    const seqs = (await entryRows(u.id)).map((r) => r.changeSeq);
    expect(new Set(seqs).size).toBe(20);
  });
});

describe('older cycles (GET /cycles/{start}/entries)', () => {
  it("lists a cycle's live entries newest first, in pages; unknown cycles are 404", async () => {
    const u = await trackedUser();
    const make = (entryDate: string) => ev.create(h, expense(h, rs(10), { entryDate }));
    const events = [make('2026-12-02'), make('2026-12-04'), make('2026-12-03'), make('2026-11-20')];
    await pushOk(u, events);
    await pushOk(u, [ev.remove(h, events[2]!.entityId, 1)]);

    const p1 = await u.as('GET', '/cycles/2026-12-01/entries?limit=1');
    expectContract(p1, listCycleEntries, 200);
    expect(p1.body.entries.map((e: { entryDate: string }) => e.entryDate)).toEqual(['2026-12-04']);
    const p2 = await u.as('GET', `/cycles/2026-12-01/entries?limit=5&cursor=${p1.body.nextCursor}`);
    expect(p2.body.entries.map((e: { entryDate: string }) => e.entryDate)).toEqual(['2026-12-02']);
    expect(p2.body.nextCursor).toBeNull();

    const missing = await u.as('GET', '/cycles/2026-12-02/entries');
    expectContract(missing, listCycleEntries, 404);
    const other = await trackedUser();
    const theirs = await other.as('GET', '/cycles/2026-12-01/entries');
    expect(theirs.body.entries).toEqual([]);
  });
});
