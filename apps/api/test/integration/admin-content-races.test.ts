import { schema } from '@paisaroll/db';
import { and, asc, eq, sql } from 'drizzle-orm';
import { expect, it, vi } from 'vitest';
import { useAdminHarness } from '../support/admin-harness';

/**
 * A-09: two staff changing one item at the same moment (PRD §13.9). The second is told so with a 409;
 * it never replaces what the first just put live.
 */
const h = useAdminHarness();
const KEY = 'faq.coins.cash';
const REASON = 'Copy review sign-off, ticket 512';

async function item() {
  const admin = await h.addStaff('admin');
  const call = (method: string, path: string, body: Record<string, unknown>) =>
    h.adminCall(method, `/admin/content/${KEY}${path}`, {
      as: admin,
      body: { locale: 'en', ...body },
    });
  const save = (baseVersion: number | null) =>
    call('PUT', '', { kind: 'faq', body: `Text ${baseVersion}`, baseVersion });
  const publish = (version: number) => call('POST', '/publish', { version, reason: REASON });
  const rollback = (toVersion: number) => call('POST', '/rollback', { toVersion, reason: REASON });
  // 1 was live, 2 is live, 3 is the draft both of them are looking at.
  for (const base of [null, 1, 2]) {
    expect((await save(base)).status).toBe(200);
    if (base !== 2) expect((await publish((base ?? 0) + 1)).status).toBe(200);
  }
  return { publish, rollback };
}

/** Sends the requests one by one, each waiting on the item, then lets them go in that order. */
async function inTurn<T>(calls: (() => Promise<T>)[]): Promise<T[]> {
  const running: Promise<T>[] = [];
  await h.db.transaction(async (tx) => {
    await tx
      .select()
      .from(schema.content)
      .where(and(eq(schema.content.key, KEY), eq(schema.content.version, 3)))
      .for('update');
    for (const c of calls) {
      running.push(c());
      await vi.waitFor(async () => {
        const { rows } = await h.db.execute<{ n: number }>(
          sql`select count(*)::int as n from pg_stat_activity where wait_event_type = 'Lock'`,
        );
        expect(rows[0]!.n).toBe(running.length);
      }, 5_000);
    }
  });
  return Promise.all(running);
}
const versions = async () =>
  (
    await h.db
      .select()
      .from(schema.content)
      .where(eq(schema.content.key, KEY))
      .orderBy(asc(schema.content.version))
  ).map((r) => `${r.version}:${r.status}`);

it('two publishes of one draft: it goes live once, with one audit row', async () => {
  const { publish } = await item();
  const [first, second] = await inTurn([() => publish(3), () => publish(3)]);
  expect([first!.status, second!.status]).toEqual([200, 409]);
  expect(second!.body.error.code).toBe('version_conflict');
  expect(await versions()).toEqual(['1:retired', '2:retired', '3:published']);
  expect(await h.auditRows('content.publish')).toHaveLength(3);
});

it('two roll backs: one new version', async () => {
  const { rollback } = await item();
  const [first, second] = await inTurn([() => rollback(1), () => rollback(1)]);
  expect([first!.status, second!.status]).toEqual([200, 409]);
  expect(await versions()).toEqual(['1:retired', '2:retired', '3:draft', '4:published']);
  expect(await h.auditRows('content.rollback')).toHaveLength(1);
});

it('a publish behind a roll back does not undo it: the draft is no longer the latest version', async () => {
  const { publish, rollback } = await item();
  const [first, second] = await inTurn([() => rollback(1), () => publish(3)]);
  expect(first!.status).toBe(200);
  expect(await versions()).toEqual(['1:retired', '2:retired', '3:draft', '4:published']);
  expect(second!.status).toBe(409);
  expect(second!.body.error.code).toBe('version_conflict');
});
