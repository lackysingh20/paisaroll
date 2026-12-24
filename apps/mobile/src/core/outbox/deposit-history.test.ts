/** A synced deposit joins the goal's history kept for offline (screens.md P-GoalDetail, O). */
import createClient from 'openapi-fetch';

import type { components, paths } from '@/core/api';
import { deleteUserDatabase, openUserDatabase } from '@/core/db';

import { createOutboxStore } from './store';
import { createSyncEngine } from './sync';

const USER = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';
const PHONE = '0193a1b2-0000-7000-8000-000000000001';
const TRIP = '0193a1b2-0000-7000-8000-000000000002';
const NOW = Date.parse('2026-12-05T08:00:00.000Z');
type GoalDeposit = components['schemas']['GoalDeposit'];

const deposit = (id: string, amountPaise: number): GoalDeposit => ({
  id,
  amountPaise,
  depositDate: '2026-12-05',
  createdAt: '2026-12-05T13:30:00+05:30',
});

beforeEach(() => deleteUserDatabase(USER));

async function syncOne(kept: GoalDeposit[] | null) {
  const { db, close } = await openUserDatabase(USER);
  const store = createOutboxStore(db, { now: () => NOW });
  if (kept) store.saveSnapshot(`deposits:${PHONE}`, kept);
  store.saveSnapshot(`deposits:${TRIP}`, [deposit('t1', 100)]);
  store.queueDeposit({
    id: globalThis.crypto.randomUUID(),
    goalId: PHONE,
    amountPaise: 50_000,
    depositDate: '2026-12-05',
    recordedAt: NOW,
  });
  const engine = createSyncEngine({
    db,
    store,
    deviceId: () => 'device',
    now: () => NOW,
    api: createClient<paths>({
      baseUrl: 'https://api.test',
      fetch: async (request) =>
        request.method === 'POST'
          ? Response.json(
              {
                deposit: deposit('d2', 50_000),
                goal: { id: PHONE },
                milestonesCrossed: [],
                coinsAwarded: 0,
                levelChange: null,
              },
              { status: 201 },
            )
          : Response.json({ changes: [], nextCursor: 'c', hasMore: false, syncEpoch: 1 }),
    }),
  });
  await engine.sync();
  const ids = (goal: string) =>
    store.snapshot<GoalDeposit[]>(`deposits:${goal}`)?.value.map((d) => d.id);
  const result = { phone: ids(PHONE), trip: ids(TRIP) };
  close();
  return result;
}

it('first in its goal, and in no other', async () => {
  expect(await syncOne([deposit('d1', 100)])).toEqual({ phone: ['d2', 'd1'], trip: ['t1'] });
});

it('once, when the copy already has it', async () => {
  expect(await syncOne([deposit('d2', 50_000), deposit('d1', 100)])).toEqual({
    phone: ['d2', 'd1'],
    trip: ['t1'],
  });
});

it('a history never opened stays unknown, not one deposit long', async () => {
  expect((await syncOne(null)).phone).toBeUndefined();
});
