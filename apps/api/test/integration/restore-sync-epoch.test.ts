/**
 * database-restore.md §5 step 6 (orchestrator item 6): after a restore, a reviewed SQL script adds
 * an app_config version with sync_epoch raised by one, so every device resyncs and re-pushes what
 * the restore lost (offline-sync.md §13). The admin console refuses the key, so it's run by hand.
 * Here the script file itself is run, twice.
 */
import { schema } from '@paisaroll/db';
import { desc } from 'drizzle-orm';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { syncEpoch } from '../../src/modules/entries/pull';
import { useHarness } from '../support/harness';

const h = useHarness();
const SCRIPT = readFileSync(
  fileURLToPath(
    new URL('../../../../docs/engineering/runbooks/sql/raise-sync-epoch.sql', import.meta.url),
  ),
  'utf8',
);

describe('the restore runbook raises sync_epoch', () => {
  it('adds a config version with sync_epoch one higher, keeping everything else', async () => {
    const before = await syncEpoch(h.db);
    const [old] = await h.db
      .select()
      .from(schema.appConfig)
      .orderBy(desc(schema.appConfig.version));

    await h.pool.query(SCRIPT);
    expect(await syncEpoch(h.db)).toBe(before + 1);
    await h.pool.query(SCRIPT);
    expect(await syncEpoch(h.db)).toBe(before + 2);

    const rows = await h.db.select().from(schema.appConfig).orderBy(desc(schema.appConfig.version));
    expect(rows.map((r) => r.version)).toEqual([old!.version + 2, old!.version + 1, old!.version]);
    // Only sync_epoch differs from the version it copied.
    expect(rows[0]!.values).toEqual({ ...old!.values, sync_epoch: before + 2 });
    expect(rows[0]).toMatchObject({
      flags: old!.flags,
      minAndroidVersion: old!.minAndroidVersion,
      minIosVersion: old!.minIosVersion,
      publishedBy: 'restore-runbook',
    });
  });
});
