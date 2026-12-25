import type { RouteConfig } from '@hono/zod-openapi';
import { appRoutes, listDevices } from '@paisaroll/contracts';
import { adminRoutes } from '@paisaroll/contracts/admin';
import { schema } from '@paisaroll/db';
import { eq } from 'drizzle-orm';
import { expect, it } from 'vitest';
import { useAdminHarness } from '../support/admin-harness';
import { expectContract, uuid } from '../support/harness';
import { insertEntry, newUser, rs, setUpTracker, takeQuiz } from './domain/helpers';

/**
 * Lists page by cursor (api.md rule 9): a fixed order, a limit, and a cursor that never skips or
 * repeats a row when new rows arrive between pages. Every case has rows that tie on the sort time,
 * and more rows, some tying too, arrive after each page.
 */
const h = useAdminHarness();
type Body = Record<string, unknown>;
interface Case {
  /** Reads the list at a query string. */
  read: (query: string) => Promise<{ status: number; body: unknown }>;
  /** The array in the answer, and what tells its rows apart. */
  field: string;
  key: (row: Body) => unknown;
  /** Adds new rows; `n` counts the pages read so far. */
  arrive: (n: number) => Promise<unknown>;
  /** Default: the answer has a next cursor. */
  more?: (body: Body) => boolean;
}
const SEEDED = 7;
const many = <T>(n: number, make: (i: number) => T) => Array.from({ length: n }, (_, i) => make(i));
/** 04:00 UTC on 1 December plus whole hours; two rows share each hour. */
const T0 = Date.parse('2026-12-01T04:00:00Z');
const pairTime = (i: number) => new Date(T0 + Math.floor(i / 2) * 3_600_000);
/** A new row's time: later than every seeded one, the same for two rows. */
const newTime = (n: number) => new Date(T0 + (100 + n) * 3_600_000);

async function asViewer(path: string, params = '') {
  const viewer = await h.addStaff('viewer');
  return (query: string) =>
    h.adminCall('GET', `${path}?${params}${query.slice(1)}`, { as: viewer });
}
async function trackedUser() {
  const u = await newUser(h);
  await takeQuiz(u);
  await setUpTracker(u);
  return u;
}
type TestUser = Awaited<ReturnType<typeof newUser>>;
const asUser = (u: TestUser, path: string) => (query: string) => u.as('GET', `${path}${query}`);
const byId = (row: Body) => row['id'];

const coinRows = (userId: string, n: number, time: (i: number) => Date) =>
  h.db.insert(schema.coinLedger).values(
    many(n, (i) => ({
      userId,
      type: 'earn' as const,
      reason: 'support_adjustment' as const,
      coins: 5,
      on: '2026-12-01',
      expiresOn: '2027-12-01',
      createdAt: time(i),
    })),
  );
const auditRows = (action: string, n: number, time: (i: number) => Date, key?: string) =>
  h.db.insert(schema.auditLog).values(
    many(n, () => uuid()).map((id, i) => ({
      id,
      at: time(i),
      actorType: 'staff' as const,
      actor: 'someone',
      action,
      reason: id,
      details: { key, version: i + 2, from: false, to: true },
    })),
  );
const contentRow = (key: string, version = 1) => ({
  key,
  locale: 'en' as const,
  version,
  kind: 'faq' as const,
  body: 'Text.',
  updatedBy: 'test',
});
async function configVersions(from: number, n: number) {
  const [first] = await h.db.select().from(schema.appConfig).limit(1);
  await h.db.insert(schema.appConfig).values(many(n, (i) => ({ ...first!, version: from + i })));
}
async function heldReferrals(n: number, time: (i: number) => Date) {
  for (let i = 0; i < n; i += 1) {
    const [referrer, friend] = [await newUser(h), await newUser(h)];
    await h.db.insert(schema.referrals).values({
      referrerId: referrer.id,
      friendId: friend.id,
      attribution: 'typed',
      status: 'pending_review',
      flags: [],
      createdAt: time(i),
    });
  }
}

/** Every route that takes a cursor. */
const CASES: Record<string, () => Promise<Case>> = {
  listPlanHistory: async () => {
    const u = await trackedUser();
    await u.as('GET', '/plan/current');
    const [plan] = await h.db
      .select()
      .from(schema.monthlyPlans)
      .where(eq(schema.monthlyPlans.userId, u.id));
    const base = { ...plan!, id: undefined, status: 'closed' as const };
    const month = (i: number) => ({
      cycleStart: `2026-${String(i).padStart(2, '0')}-01`,
      cycleEnd: `2026-${String(i).padStart(2, '0')}-28`,
    });
    await h.db
      .insert(schema.monthlyPlans)
      .values(many(SEEDED, (i) => ({ ...base, ...month(i + 2) })));
    return {
      read: asUser(u, '/plan/history'),
      field: 'plans',
      key: (p) => (p['cycle'] as { start: string }).start,
      // Only a cycle that closes adds one, and there is one a month.
      arrive: async (n) => {
        if (n <= 3) await h.db.insert(schema.monthlyPlans).values({ ...base, ...month(8 + n) });
      },
    };
  },
  pullEntries: async () => {
    const u = await trackedUser();
    const add = () => insertEntry(h, u.id, { amountPaise: rs(10), entryDate: '2026-12-02' });
    for (let i = 0; i < SEEDED; i += 1) await add();
    return {
      read: asUser(u, '/entries'),
      field: 'changes',
      key: byId,
      // This list is oldest change first, so new rows are at its end and are read too.
      arrive: async (n) => n <= 3 && add(),
      more: (body) => body['hasMore'] === true,
    };
  },
  listCycleEntries: async () => {
    const u = await trackedUser();
    const add = (entryDate: string) => insertEntry(h, u.id, { amountPaise: rs(10), entryDate });
    for (let i = 0; i < SEEDED; i += 1) await add(`2026-12-0${1 + Math.floor(i / 3)}`);
    return {
      read: asUser(u, '/cycles/2026-12-01/entries'),
      field: 'entries',
      key: byId,
      arrive: async () => {
        await add('2026-12-03'); // on the newest seeded day
        await add('2026-12-06');
      },
    };
  },
  listGoals: async () => {
    const u = await newUser(h);
    const add = (n: number, time: (i: number) => Date) =>
      h.db.insert(schema.goals).values(
        many(n, (i) => ({
          userId: u.id,
          kind: 'custom' as const,
          tile: 'trip' as const,
          name: 'Goa trip',
          targetPaise: rs(20_000),
          targetDate: '2027-06-06',
          status: 'achieved' as const, // these have no limit; active ones stop at 5
          createdAt: time(i),
        })),
      );
    await add(SEEDED, pairTime);
    return {
      read: asUser(u, '/goals'),
      field: 'goals',
      key: byId,
      // Oldest first, so new goals are at the end and are read too.
      arrive: async (n) => n <= 3 && add(2, () => newTime(n)),
    };
  },
  listBills: async () => {
    const u = await newUser(h);
    const add = (n: number, dueDay: number) =>
      h.db.insert(schema.bills).values(
        many(n, () => ({
          userId: u.id,
          name: 'Rent',
          amountPaise: rs(100),
          dueDay,
          category: 'bills' as const,
          createdAt: pairTime(0),
        })),
      );
    await add(4, 10);
    await add(3, 20);
    return {
      read: asUser(u, '/bills'),
      field: 'bills',
      key: byId,
      // By due date: one new bill before every page, one after.
      arrive: async (n) => {
        if (n > 3) return;
        await add(1, 7);
        await add(1, 25);
      },
    };
  },
  listCoinHistory: async () => {
    const u = await newUser(h);
    await coinRows(u.id, SEEDED, pairTime);
    return {
      read: asUser(u, '/coins/history'),
      field: 'entries',
      key: byId,
      arrive: (n) => coinRows(u.id, 2, () => newTime(n)),
    };
  },
  listGoalDeposits: async () => {
    const u = await newUser(h);
    const [goal] = await h.db
      .insert(schema.goals)
      .values({
        userId: u.id,
        kind: 'custom',
        tile: 'trip',
        name: 'Goa trip',
        targetPaise: rs(20_000),
        targetDate: '2027-06-06',
      })
      .returning({ id: schema.goals.id });
    const add = (n: number, time: (i: number) => Date) =>
      h.db.insert(schema.goalDeposits).values(
        many(n, (i) => ({
          userId: u.id,
          goalId: goal!.id,
          amountPaise: rs(100),
          depositDate: '2026-12-01',
          idempotencyKey: uuid(),
          createdAt: time(i),
        })),
      );
    await add(SEEDED, pairTime);
    return {
      read: asUser(u, `/goals/${goal!.id}/deposits`),
      field: 'deposits',
      key: byId,
      arrive: (n) => add(2, () => newTime(n)),
    };
  },
  listCycles: async () => {
    const u = await trackedUser();
    // Seven cycles: the open one in December and six before it.
    await h.db
      .update(schema.trackerProfiles)
      .set({ trackingSince: '2026-06-01' })
      .where(eq(schema.trackerProfiles.userId, u.id));
    return {
      read: asUser(u, '/cycles'),
      field: 'cycles',
      key: (c) => c['start'],
      arrive: async () => {}, // only a new salary day adds one
    };
  },
  listStatements: async () => {
    const u = await newUser(h);
    const [consent] = await h.db
      .insert(schema.consents)
      .values({
        userId: u.id,
        type: 'statement_processing',
        status: 'granted',
        documentVersion: '1.0',
      })
      .returning();
    const add = (n: number, time: (i: number) => Date) =>
      h.db.insert(schema.statements).values(
        many(n, (i) => ({
          userId: u.id,
          consentId: consent!.id,
          status: 'failed' as const,
          uploadedAt: time(i),
        })),
      );
    await add(SEEDED, pairTime);
    return {
      read: asUser(u, '/statements'),
      field: 'statements',
      key: byId,
      arrive: (n) => add(2, () => newTime(n)),
    };
  },
  adminListUserCoins: async () => {
    const u = await newUser(h);
    await coinRows(u.id, SEEDED, pairTime);
    return {
      read: await asViewer(`/admin/users/${u.id}/coins`),
      field: 'items',
      key: byId,
      arrive: (n) => coinRows(u.id, 2, () => newTime(n)),
    };
  },
  listDevices: async () => {
    const u = await newUser(h);
    const add = (n: number, time: (i: number) => Date) =>
      h.db.insert(schema.devices).values(
        many(n, (i) => ({
          userId: u.id,
          installId: uuid(),
          platform: 'android' as const,
          appVersion: '1.0.0',
          active: false,
          lastSeenAt: time(i),
        })),
      );
    await add(SEEDED - 1, pairTime); // and the one signed in on
    return {
      read: asUser(u, '/devices'),
      field: 'devices',
      key: (d) => d['deviceId'],
      arrive: (n) => add(2, () => newTime(n)),
    };
  },
  adminListUserNotifications: async () => {
    const u = await newUser(h);
    const add = (n: number, time: (i: number) => Date) =>
      h.db.insert(schema.notifications).values(
        many(n, (i) => ({
          userId: u.id,
          kind: 'N01' as const,
          channel: 'push' as const,
          dedupeKey: uuid(),
          status: 'sent' as const,
          scheduledFor: time(i),
          createdAt: time(i),
        })),
      );
    await add(SEEDED, pairTime);
    return {
      read: await asViewer(`/admin/users/${u.id}/notifications`),
      field: 'items',
      key: byId,
      arrive: (n) => add(2, () => newTime(n)),
    };
  },
  adminListPrivacyRequests: async () => {
    const add = (n: number, time: (i: number) => Date) =>
      h.db.insert(schema.privacyRequests).values(
        many(n, (i) => ({
          userId: uuid(),
          kind: 'export' as const,
          status: 'queued' as const,
          dueAt: time(i),
        })),
      );
    await add(SEEDED, pairTime);
    return {
      read: await asViewer('/admin/privacy/requests'),
      field: 'items',
      key: byId,
      // Oldest due first: a new request is due later than every open one of its kind.
      arrive: async (n) => n <= 3 && add(2, () => newTime(n)),
    };
  },
  adminListReferralReviews: async () => {
    await heldReferrals(SEEDED, pairTime);
    return {
      read: await asViewer('/admin/referrals/review'),
      field: 'items',
      key: byId,
      arrive: async (n) => n <= 3 && heldReferrals(2, () => newTime(n)),
    };
  },
  adminListUserReferrals: async () => {
    const u = await newUser(h);
    const add = async (n: number, time: (i: number) => Date) => {
      for (let i = 0; i < n; i += 1) {
        await h.db.insert(schema.referrals).values({
          referrerId: u.id,
          friendId: (await newUser(h)).id,
          attribution: 'typed',
          status: 'joined',
          flags: [],
          createdAt: time(i),
        });
      }
    };
    await add(SEEDED, pairTime);
    return {
      read: await asViewer(`/admin/users/${u.id}/referrals`),
      field: 'items',
      key: byId,
      arrive: async (n) => n <= 3 && add(2, () => newTime(n)),
    };
  },
  adminListPrivacyNotes: async () => {
    const [request] = await h.db
      .insert(schema.privacyRequests)
      .values({ userId: uuid(), kind: 'export', status: 'queued', dueAt: pairTime(0) })
      .returning();
    const add = (n: number, time: (i: number) => Date) =>
      h.db.insert(schema.auditLog).values(
        many(n, (i) => ({
          at: time(i),
          actorType: 'staff' as const,
          actor: 'someone',
          action: 'privacy_request.note',
          targetUserId: request!.userId,
          reason: 'A note on the request.',
          details: { privacyRequestId: request!.id },
        })),
      );
    await add(SEEDED, pairTime);
    const support = await h.addStaff('support');
    return {
      read: (query) =>
        h.adminCall('GET', `/admin/privacy/requests/${request!.id}/notes${query}`, { as: support }),
      field: 'items',
      key: byId,
      // Oldest first, so new notes are at the end and are read too.
      arrive: async (n) => n <= 3 && add(2, () => newTime(n)),
    };
  },
  adminListStaff: async () => {
    const admin = await h.addStaff('admin');
    const add = (n: number, time: (i: number) => Date) =>
      h.db.insert(schema.staffUsers).values(
        many(n, (i) => ({
          email: `${uuid()}@example.com`,
          role: 'viewer' as const,
          createdBy: 'test',
          createdAt: time(i),
        })),
      );
    await add(SEEDED - 1, pairTime); // and the admin reading it
    return {
      read: (query) => h.adminCall('GET', `/admin/staff${query}`, { as: admin }),
      field: 'items',
      key: byId,
      arrive: async (n) => n <= 3 && add(2, () => newTime(n)),
    };
  },
  adminListConfigVersions: async () => {
    await configVersions(2, SEEDED - 1);
    return {
      read: await asViewer('/admin/config/versions'),
      field: 'items',
      key: (v) => v['version'],
      arrive: (n) => configVersions(100 + n, 1),
    };
  },
  adminListConfigKeyHistory: async () => {
    const add = (n: number, time: (i: number) => Date) =>
      auditRows('config.key.change', n, time, 'sync_epoch');
    await add(SEEDED, pairTime);
    return {
      read: await asViewer('/admin/config/keys/sync_epoch/history'),
      field: 'items',
      key: (r) => r['reason'],
      arrive: (n) => add(2, () => newTime(n)),
    };
  },
  adminListContent: async () => {
    const add = (rows: ReturnType<typeof contentRow>[]) => h.db.insert(schema.content).values(rows);
    await add(many(SEEDED, (i) => contentRow(`faq.item.${i}`)));
    return {
      read: await asViewer('/admin/content'),
      field: 'items',
      key: (c) => c['key'],
      // Key order: one new item before every page, one after; and an item gets a new version.
      arrive: async (n) => {
        if (n > 3) return;
        await add([contentRow(`faq.a.${n}`), contentRow(`faq.z.${n}`)]);
        await add([contentRow('faq.item.0', n + 1), contentRow('faq.item.6', n + 1)]);
      },
    };
  },
  adminListContentVersions: async () => {
    const add = (from: number, n: number) =>
      h.db.insert(schema.content).values(many(n, (i) => contentRow('faq.item', from + i)));
    await add(1, SEEDED);
    return {
      read: await asViewer('/admin/content/faq.item/versions', 'locale=en&'),
      field: 'items',
      key: (v) => v['version'],
      arrive: (n) => add(100 + n, 1),
    };
  },
  adminListAudit: async () => {
    await auditRows('test.row', SEEDED, pairTime);
    return {
      read: await asViewer('/admin/audit'),
      field: 'items',
      key: byId,
      arrive: (n) => auditRows('test.row', 2, () => newTime(n)),
    };
  },
};

const everyRoute = [...appRoutes, ...adminRoutes] as readonly RouteConfig[];
const queryOf = (r: RouteConfig) =>
  Object.keys((r.request?.query as { shape?: object } | undefined)?.shape ?? {});

it('every route that takes a cursor also takes a limit, and has a case here', () => {
  const paged = everyRoute.filter((r) => queryOf(r).includes('cursor'));
  expect(paged.filter((r) => !queryOf(r).includes('limit'))).toEqual([]);
  expect(Object.keys(CASES).sort()).toEqual(paged.map((r) => r.operationId!).sort());
});

it.each(Object.keys(CASES))(
  '%s: the same order each time, no more than the limit, no row skipped or repeated',
  async (name) => {
    const {
      read,
      field,
      key,
      arrive,
      more = (b) => b['nextCursor'] !== null,
    } = await CASES[name]!();
    const page = async (query: string) => {
      const res = await read(query);
      expect(res.status).toBe(200);
      const body = res.body as Body;
      return { body, keys: (body[field] as Body[]).map(key) };
    };
    const whole = (await page('?limit=100')).keys;
    expect(whole).toHaveLength(SEEDED);
    expect((await page('?limit=100')).keys).toEqual(whole);

    const seen: unknown[] = [];
    let cursor = '';
    for (let n = 1; ; n += 1) {
      const { body, keys } = await page(`?limit=2${cursor}`);
      expect(keys.length).toBeLessThanOrEqual(2);
      seen.push(...keys);
      if (!more(body)) break;
      expect(n, 'the pages end').toBeLessThan(20);
      cursor = `&cursor=${encodeURIComponent(String(body['nextCursor']))}`;
      await arrive(n);
    }
    expect(new Set(seen).size, 'no row twice').toBe(seen.length);
    expect(seen.filter((k) => whole.includes(k))).toEqual(whole);
  },
);

it('listDevices: devices last seen at the same moment come in a fixed order', async () => {
  const u = await newUser(h);
  const ids = many(4, () => uuid()).sort();
  // The install ids run the other way, so no index gives this order by itself.
  const installs = many(4, () => uuid())
    .sort()
    .reverse();
  await h.db.insert(schema.devices).values(
    ids.map((id, i) => ({
      id,
      userId: u.id,
      installId: installs[i]!,
      platform: 'android' as const,
      appVersion: '1.0.0',
      active: false,
      lastSeenAt: new Date(T0),
    })),
  );
  const res = await u.as('GET', '/devices');
  expectContract(res, listDevices, 200);
  expect(res.body.devices.map((d: { deviceId: string }) => d.deviceId)).toEqual([
    u.deviceId,
    ...installs,
  ]);
});
