import { listAudit } from '@paisaroll/contracts/admin';
import { schema } from '@paisaroll/db';
import { sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { AUDIT_EXPORT_MAX_ROWS } from '../../src/admin/audit';
import { useAdminHarness } from '../support/admin-harness';
import { expectContract, uuid } from '../support/harness';
import { statementsOf } from '../support/query-count';

const h = useAdminHarness();

async function seed() {
  const user = uuid();
  const staff = uuid();
  const rows = await h.db
    .insert(schema.auditLog)
    .values([
      {
        at: new Date('2026-12-01T04:00:00Z'),
        actorType: 'staff',
        actor: staff,
        action: 'user.reveal',
        targetUserId: user,
        reason: 'Support request: ticket 1',
      },
      {
        at: new Date('2026-12-02T04:00:00Z'),
        actorType: 'staff',
        actor: staff,
        action: 'user.sessions.revoke',
        targetUserId: user,
        reason: '=HYPERLINK("http://x") and "quotes", commas',
      },
      {
        at: new Date('2026-12-03T04:00:00Z'),
        actorType: 'system',
        actor: 'api',
        action: 'privacy.export_requested',
        targetUserId: user,
      },
      {
        at: new Date('2026-12-04T04:00:00Z'),
        actorType: 'staff',
        actor: staff,
        action: 'user.reveal',
        targetUserId: uuid(),
        reason: 'Fraud review: ticket 2',
      },
    ])
    .returning({ id: schema.auditLog.id, at: schema.auditLog.at });
  const id = (day: number) => rows.find((r) => r.at.getUTCDate() === day)!.id;
  return { user, staff, id };
}

const ids = (body: { items: { id: string }[] }) => body.items.map((i) => i.id);

describe('A-10 GET /admin/audit filters (PRD §13.10)', () => {
  it('filters by exact action, and by date: from inclusive, to exclusive', async () => {
    const s = await seed();
    const viewer = await h.addStaff('viewer');

    const reveals = await h.adminCall('GET', '/admin/audit?action=user.reveal', { as: viewer });
    expectContract(reveals, listAudit, 200);
    expect(ids(reveals.body)).toEqual([s.id(4), s.id(1)]);

    const from = encodeURIComponent('2026-12-02T04:00:00.000Z');
    const to = encodeURIComponent('2026-12-04T04:00:00.000Z');
    const range = await h.adminCall('GET', `/admin/audit?from=${from}&to=${to}`, { as: viewer });
    expectContract(range, listAudit, 200);
    expect(ids(range.body)).toEqual([s.id(3), s.id(2)]);

    const all = await h.adminCall(
      'GET',
      `/admin/audit?targetUserId=${s.user}&actor=${s.staff}&action=user.reveal&from=${from}`,
      { as: viewer },
    );
    expect(ids(all.body)).toEqual([]);
  });

  it('pages through a filtered list', async () => {
    const s = await seed();
    const viewer = await h.addStaff('viewer');
    const first = await h.adminCall('GET', '/admin/audit?action=user.reveal&limit=1', {
      as: viewer,
    });
    expect(ids(first.body)).toEqual([s.id(4)]);
    const second = await h.adminCall(
      'GET',
      `/admin/audit?action=user.reveal&limit=1&cursor=${encodeURIComponent(first.body.nextCursor)}`,
      { as: viewer },
    );
    expect(ids(second.body)).toEqual([s.id(1)]);
    expect(second.body.nextCursor).toBeNull();
  });

  it('refuses a date that is not a timestamp', async () => {
    const viewer = await h.addStaff('viewer');
    const res = await h.adminCall('GET', '/admin/audit?from=yesterday', { as: viewer });
    expect(res.status).toBe(400);
  });
});

/** Splits one CSV line written by the export (quoted fields may hold commas and quotes). */
function cells(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  out.push(cur);
  return out;
}

/** The export answers CSV, so it is read raw rather than through `adminCall` (which parses JSON). */
function exportCsv(as: { sub: string; email: string }, query: string) {
  return h.admin.request(`/admin/audit/export?${query}`, {
    headers: { 'x-goog-iap-jwt-assertion': h.iap.assertion(as, h.nowSeconds()) },
  });
}

describe('A-10 GET /admin/audit/export (admin only, PROPOSED)', () => {
  it('exports the filtered log as CSV, newest first, and audits the export', async () => {
    const s = await seed();
    const admin = await h.addStaff('admin');

    const res = await exportCsv(admin, `targetUserId=${s.user}`);

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toMatch(/^text\/csv/);
    expect(res.headers.get('content-disposition')).toMatch(/^attachment; filename=/);
    const text = await res.text();
    const lines = text.trimEnd().split('\r\n');
    expect(lines[0]).toBe('id,at,actor_type,actor,action,target_user_id,reason');
    expect(lines.slice(1).map((l) => cells(l)[0])).toEqual([s.id(3), s.id(2), s.id(1)]);
    const revoke = cells(lines[2]!);
    expect(revoke).toEqual([
      s.id(2),
      '2026-12-02T04:00:00.000Z',
      'staff',
      s.staff,
      'user.sessions.revoke',
      s.user,
      // A leading = is neutralised so a spreadsheet never runs it as a formula (CSV injection).
      `'=HYPERLINK("http://x") and "quotes", commas`,
    ]);
    expect(cells(lines[1]!)[6]).toBe('');

    const audit = await h.auditRows('audit.export');
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({
      actorType: 'staff',
      actor: admin.id,
      targetUserId: null,
      details: expect.objectContaining({ rows: 3, targetUserId: s.user }),
    });
  });

  // Orchestrator item 4: calendar days are IST (apps/api/CLAUDE.md), so at 23:30 UTC the file is
  // already dated the next day.
  it("names the file by today's date in India", async () => {
    const admin = await h.addStaff('admin');
    h.clock.set('2026-12-24T23:30:00.000Z');
    const res = await exportCsv(admin, 'action=user.reveal');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-disposition')).toBe(
      'attachment; filename="paisaroll-audit-2026-12-25.csv"',
    );
  });

  it(`stops at ${AUDIT_EXPORT_MAX_ROWS} rows`, async () => {
    await h.db.execute(sql`
      insert into audit_log (at, actor_type, actor, action)
      select timestamptz '2026-12-01 00:00:00+00' + make_interval(secs => g), 'system', 'api', 'bulk'
      from generate_series(1, ${AUDIT_EXPORT_MAX_ROWS + 5}) as g`);
    const admin = await h.addStaff('admin');
    const r = await exportCsv(admin, 'action=bulk');
    expect(r.status).toBe(200);
    const lines = (await r.text()).trimEnd().split('\r\n');
    expect(lines).toHaveLength(AUDIT_EXPORT_MAX_ROWS + 1);
    expect((await h.auditRows('audit.export'))[0]!.details).toMatchObject({
      rows: AUDIT_EXPORT_MAX_ROWS,
      truncated: true,
    });
  });
});

describe('A-10 with a long log', () => {
  it('the list and the export read the newest rows from the index, not the whole log', async () => {
    await h.db.execute(sql`
      insert into audit_log (at, actor_type, actor, action)
      select '2026-12-05T00:00:00Z'::timestamptz - n * interval '1 minute', 'system', 'api', 'test'
      from generate_series(1, 20000) n`);
    await h.db.execute(sql`analyze audit_log`);
    const admin = await h.addStaff('admin');
    for (const path of ['/admin/audit', '/admin/audit/export']) {
      const sent = await statementsOf(h.pool, async () => {
        expect((await h.adminCall('GET', path, { as: admin })).status).toBe(200);
      });
      const read = sent.find((q) => /from "audit_log".*order by/s.test(q))!;
      const plan = await h.pool.query(`explain (generic_plan) ${read}`);
      expect(JSON.stringify(plan.rows)).toContain('audit_log_at_idx');
    }
  });
});
