/**
 * Everything the app can queue offline must be something the api takes: a queued item with no route,
 * or that fails its contract, would only be refused hours later. Each request the phone really sends
 * is checked against the contract's own schemas (packages/contracts), which the api validates with.
 */
import type { SyncOp } from '@/core/db';

import { fakeServer, resetPhones, startPhone, type Phone } from './testing/sync-harness';
import type { NewEntry } from './types';

interface Route {
  method: string;
  path: string;
  request: {
    params?: Schema;
    headers?: Schema;
    body: { content: { 'application/json': { schema: Schema } } };
  };
}
interface Schema {
  safeParse(value: unknown): { success: boolean; error?: { issues: unknown[] } };
}

// Loaded this way so the app's own typecheck doesn't take in the contracts package.
const contract = jest.requireActual<Record<string, Route>>(
  '../../../../../packages/contracts/src/index.ts',
);

const NOW = Date.parse('2026-12-10T06:30:00.000Z');
const TODAY = '2026-12-10';
const GOAL = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e01';
const DEPOSIT = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e02';

const both = { amountPaise: 24_000, entryDate: TODAY, note: 'Lunch' };
/** One of each type the phone creates; a new type doesn't compile until it is added here. */
const ENTRIES: { [T in NewEntry['type']]: Extract<NewEntry, { type: T }> } = {
  expense: { ...both, type: 'expense', category: 'food', source: 'manual' },
  income: {
    ...{ ...both, type: 'income', incomeKind: 'refund' },
    ...{ category: 'shopping', source: 'voice' },
  },
  investment: { ...both, type: 'investment', source: 'text' },
};

type Ids = Record<NewEntry['type'], string>;
/** `ids`: one entry of each type, from two days ago, that the server already has. */
type Case = [name: string, queue: (phone: Phone, ids: Ids) => void];
const TYPES = Object.keys(ENTRIES) as NewEntry['type'][];

/** How the app queues each kind; a new kind doesn't compile until it is added here. */
const QUEUED: Record<SyncOp, { route: string; cases: Case[] }> = {
  'entry.create': {
    route: 'pushEntries',
    cases: TYPES.map((type) => [type, (phone) => void phone.store.createEntry(ENTRIES[type])]),
  },
  'entry.update': {
    route: 'pushEntries',
    cases: TYPES.map((type) => [
      type,
      (phone, ids) =>
        void phone.store.updateEntry(ids[type], {
          ...{ amountPaise: 30_000, note: null, entryDate: '2026-12-09' },
          ...(type === 'expense' ? { category: 'travel' } : {}),
          ...(type === 'income' ? { incomeKind: 'refund', category: 'food' } : {}),
        }),
    ]),
  },
  'entry.delete': {
    route: 'pushEntries',
    cases: [['any type', (phone, ids) => phone.store.deleteEntry(ids.expense)]],
  },
  'day.no_spend': {
    route: 'pushEntries',
    cases: [['today', (phone) => phone.store.markNoSpend(TODAY)]],
  },
  'goal.deposit': {
    route: 'createGoalDeposit',
    cases: [
      [
        'money added',
        (phone) =>
          phone.store.queueDeposit({
            ...{ id: DEPOSIT, goalId: GOAL, amountPaise: 50_000 },
            ...{ depositDate: TODAY, recordedAt: NOW },
          }),
      ],
    ],
  },
};

const CASES = Object.entries(QUEUED).flatMap(([op, { route, cases }]) =>
  cases.map(([name, queue]) => ({ op: op as SyncOp, name, route, queue })),
);

/** A phone whose sent requests can be read back in full. */
async function phoneAndRequests() {
  const server = fakeServer({ now: () => NOW });
  const sent: { url: URL; request: Request; body: Record<string, unknown> }[] = [];
  const phone = await startPhone({
    server: {
      fetch: async (request) => {
        if (request.method === 'POST')
          sent.push({ url: new URL(request.url), request, body: await request.clone().json() });
        return server.fetch(request);
      },
    },
    now: () => NOW,
    wait: () => undefined,
  });
  return { phone, sent };
}

/** The contract path as a pattern: `/goals/{id}/deposits` matches one id. */
const matches = (route: Route, path: string) =>
  new RegExp(`^${route.path.replace(/\{\w+\}/g, '[^/]+')}$`).test(path);

const issues = (schema: Schema | undefined, value: unknown) =>
  schema ? (schema.safeParse(value).error?.issues ?? []) : ['the contract has no schema'];

let phone: Phone;
let sent: Awaited<ReturnType<typeof phoneAndRequests>>['sent'];

beforeEach(async () => {
  await resetPhones();
  ({ phone, sent } = await phoneAndRequests());
});
afterEach(() => phone.kill());

describe('what the app queues, the api takes', () => {
  it.each(CASES)('$op: $name', async ({ op, route: name, queue }) => {
    const route = contract[name]!;
    const ids = Object.fromEntries(
      TYPES.map((type) => [
        type,
        phone.store.createEntry({ ...ENTRIES[type], entryDate: '2026-12-08' }).id,
      ]),
    ) as Ids;
    await phone.drain();
    sent.length = 0;

    queue(phone, ids);
    expect(await phone.drain()).toEqual({ state: 'done' });

    expect(sent).toHaveLength(1);
    const { url, request, body } = sent[0]!;
    expect(request.method.toLowerCase()).toBe(route.method);
    expect(matches(route, url.pathname)).toBe(true);
    expect(issues(route.request.body.content['application/json'].schema, body)).toEqual([]);
    if (op === 'goal.deposit') {
      expect(issues(route.request.params, { id: url.pathname.split('/')[2] })).toEqual([]);
      const key = request.headers.get('idempotency-key');
      expect(issues(route.request.headers, { 'idempotency-key': key })).toEqual([]);
    } else {
      expect(body.events).toMatchObject([{ op }]);
    }
  });

  it('the check can fail: the contract refuses an unknown kind', () => {
    const { schema } = contract.pushEntries!.request.body.content['application/json'];
    const body = {
      ...{ deviceId: GOAL, clientTime: new Date(NOW).toISOString(), outboxOldestAgeSec: 0 },
      events: [
        {
          ...{ eventId: DEPOSIT, entityId: GOAL, op: 'goal.edit' },
          ...{ occurredAt: new Date(NOW).toISOString(), payload: {} },
        },
      ],
    };
    expect(issues(schema, body)).not.toEqual([]);
  });
});
