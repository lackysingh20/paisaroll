/**
 * P2 (lane W; orchestrator, 2026-12-24): the consent ledger is append-only (consents.md §6: "The
 * app's database role may only INSERT into consents"; dpdp.md D6). A row trigger refuses UPDATE and
 * DELETE for everyone but the NOLOGIN purge role, so it binds the table's owner and this harness's
 * superuser connection too. The retention purge still deletes through that role
 * (retention-records.test.ts).
 */
import { schema } from '@paisaroll/db';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { useHarness } from '../support/harness';
import { newUser } from './domain/helpers';

const h = useHarness();
const { consents } = schema;

/** Postgres's own message, under Drizzle's "Failed query" wrapper. */
async function pgError(run: () => Promise<unknown>): Promise<string> {
  try {
    await run();
  } catch (err) {
    const e = (err as { cause?: unknown }).cause ?? err;
    return (e as Error).message;
  }
  throw new Error('expected the statement to be refused');
}

describe('consents are append-only (P2)', () => {
  it('refuses an UPDATE, even on this superuser connection, naming the rule and no data', async () => {
    const u = await newUser(h);
    const message = await pgError(() =>
      h.db.update(consents).set({ status: 'withdrawn' }).where(eq(consents.userId, u.id)),
    );
    expect(message).toMatch(/consents are append-only/);
    expect(message).not.toContain(u.id);
    const rows = await h.db.select().from(consents).where(eq(consents.userId, u.id));
    expect(rows.every((r) => r.status === 'granted')).toBe(true);
  });

  it('refuses a DELETE (not TRUNCATE) on the same connection', async () => {
    const u = await newUser(h);
    const before = await h.db.select().from(consents).where(eq(consents.userId, u.id));
    expect(before.length).toBeGreaterThan(0);
    const message = await pgError(() => h.db.delete(consents).where(eq(consents.userId, u.id)));
    expect(message).toMatch(/consents are append-only/);
    expect(await h.db.select().from(consents).where(eq(consents.userId, u.id))).toHaveLength(
      before.length,
    );
  });

  it('still takes new rows: a withdrawal is a new row, the grant stays', async () => {
    const u = await newUser(h);
    const before = await h.db.select().from(consents).where(eq(consents.userId, u.id));
    await h.db.insert(consents).values({
      userId: u.id,
      type: 'marketing',
      status: 'withdrawn',
      documentVersion: '1.0',
    });
    const after = await h.db.select().from(consents).where(eq(consents.userId, u.id));
    expect(after).toHaveLength(before.length + 1);
  });
});
