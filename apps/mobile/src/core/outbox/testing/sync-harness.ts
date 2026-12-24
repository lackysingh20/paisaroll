/**
 * Test-only: phones and a server for the sync tests. The server is an in-memory stand-in that
 * follows the real api's rules (apps/api `modules/entries/sync.ts`, `time.ts`, `store.ts`): replayed
 * event ids answer `duplicate`, an unknown entry is `invalid_entry`, a deleted one is `gone`, entry
 * dates go by the engine's window, and save times are corrected by the phone's clock skew.
 */
import { entryDateStatus, type LocalDate, type SalaryDay } from '@paisaroll/engine';
import * as ExpoSQLite from 'expo-sqlite';
import createClient from 'openapi-fetch';

import type { SqliteMock } from '../../../../__mocks__/expo-sqlite';

import type { components, paths } from '@/core/api';
import { DB_KEY, openUserDatabase, outbox, type LocalDb } from '@/core/db';
import * as SecureStore from 'expo-secure-store';

import { createOutboxStore, type OutboxStore } from '../store';
import { createSyncEngine, type SyncEngine, type SyncOutcome } from '../sync';
import type { NewEntry } from '../types';

const { testing } = ExpoSQLite as unknown as SqliteMock;

type Schemas = components['schemas'];
export type SyncEvent = Schemas['SyncEvent'];
type PushResult = Schemas['PushResult'];

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

/** The IST calendar day of an instant. */
export const istDay = (ms: number) =>
  new Date(ms + 330 * MINUTE).toISOString().slice(0, 10) as LocalDate;

export const spend = (amountPaise: number, entryDate = '2026-12-05'): NewEntry => ({
  type: 'expense',
  amountPaise,
  category: 'food',
  entryDate,
  source: 'manual',
});

export interface ServerEntry {
  id: string;
  version: number;
  changeSeq: number;
  deleted: boolean;
  fields: Record<string, unknown>;
  occurredAt: number;
  /** The save time by the server's clock (offline-sync §9). */
  occurredAtCorrected: number;
  /** The IST day the streak counts it on. */
  loggedOn: string;
}

/** What happens to one request. A Response is sent back instead of reaching the server. */
export type Fault =
  | Response
  /** Never reached the server. */
  | 'network'
  /** Reached the server, which saved it; the answer was lost. */
  | 'commit-then-drop'
  /** Never reached the server, and no answer ever comes. */
  | 'hang'
  /** Saved by the server, and no answer ever comes. */
  | 'commit-then-hang'
  | undefined;

export interface SentRequest {
  method: string;
  path: string;
  events: SyncEvent[];
  key: string | null;
}

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });

export const answer = (status: number, headers: Record<string, string> = {}, code = 'error') =>
  json(status, { error: { code, message: 'No', requestId: 'r' } }, headers);

export function fakeServer(options: { now: () => number; salaryDay?: SalaryDay }) {
  const salaryDay = options.salaryDay ?? 1;
  const entries = new Map<string, ServerEntry>();
  const outcomes = new Map<string, PushResult>();
  const marks = new Map<string, string>();
  const deposits = new Map<string, { goalId: string; amountPaise: number }>();
  const requests: SentRequest[] = [];
  const faults: ((request: SentRequest) => Fault)[] = [];
  let always: ((request: SentRequest) => Fault) | undefined;
  let onHang: (() => void) | undefined;
  let seq = 0;
  let epoch = 1;
  let pageSize = Infinity;

  class Refused extends Error {}
  const refuse = (code: string): never => {
    throw new Refused(code);
  };

  function apply(event: SyncEvent, clientTime: number): PushResult {
    const { eventId, entityId } = event;
    const seen = outcomes.get(eventId);
    if (seen) return seen.status === 'applied' ? { ...seen, status: 'duplicate' } : seen;
    let result: PushResult;
    try {
      result = act(event, clientTime);
    } catch (e) {
      if (!(e instanceof Refused)) throw e;
      result = { eventId, status: 'rejected', code: e.message as never };
    }
    outcomes.set(eventId, result);
    return result;

    function checkDate(date: unknown) {
      const status = entryDateStatus(date as LocalDate, istDay(options.now()), salaryDay);
      if (status === 'entry_date_in_future' || status === 'cycle_closed') refuse(status);
    }

    function act(e: SyncEvent, sentAt: number): PushResult {
      const received = options.now();
      const occurredAt = Date.parse(e.occurredAt);
      const occurredAtCorrected = Math.min(
        received,
        Math.max(received - 35 * DAY, occurredAt + received - sentAt),
      );
      const trusted =
        Math.abs(occurredAtCorrected - occurredAt) <= 10 * MINUTE &&
        received - occurredAtCorrected <= 48 * HOUR;
      const loggedOn = istDay(trusted ? occurredAtCorrected : received);

      if (e.op === 'day.no_spend') {
        if (e.payload.day !== loggedOn) refuse('not_today');
        if (marks.has(e.payload.day)) refuse('already_marked');
        marks.set(e.payload.day, entityId);
        return {
          eventId,
          status: 'applied',
          entity: { id: entityId, version: 1, changeSeq: ++seq },
        };
      }
      const row = entries.get(entityId);
      if (e.op === 'entry.create') {
        if (row) refuse('id_conflict');
        checkDate(e.payload.entryDate);
        const entity = { id: entityId, version: 1, changeSeq: ++seq };
        entries.set(entityId, {
          ...entity,
          deleted: false,
          fields: { ...e.payload },
          occurredAt,
          occurredAtCorrected,
          loggedOn,
        });
        return { eventId, status: 'applied', entity };
      }
      if (!row) return refuse('invalid_entry');
      if (row.deleted) return { eventId, status: 'gone' };
      checkDate(row.fields.entryDate);
      if (e.op === 'entry.update') {
        checkDate(e.payload.entryDate ?? row.fields.entryDate);
        Object.assign(row.fields, e.payload);
      } else row.deleted = true;
      row.version += 1;
      row.changeSeq = ++seq;
      return {
        eventId,
        status: 'applied',
        entity: { id: row.id, version: row.version, changeSeq: row.changeSeq },
      };
    }
  }

  const change = (row: ServerEntry) => {
    const { id, version, changeSeq, deleted, fields } = row;
    if (deleted) return { id, version, changeSeq, deleted };
    return {
      ...{ id, version, changeSeq, deleted },
      type: fields.type,
      amountPaise: fields.amountPaise,
      category: fields.category ?? null,
      incomeKind: fields.incomeKind ?? null,
      note: fields.note ?? null,
      entryDate: fields.entryDate,
      source: fields.source,
      occurredAt: new Date(row.occurredAt).toISOString(),
      goalId: null,
      billId: null,
    };
  };

  function handle(request: SentRequest, body: Record<string, unknown>, url: URL): Response {
    if (request.method === 'POST' && request.path === '/entries') {
      const clientTime = Date.parse(body.clientTime as string);
      return json(200, {
        serverTime: new Date(options.now()).toISOString(),
        results: request.events.map((e) => apply(e, clientTime)),
        authoritative: {
          streak: { current: 3, best: 5, freezesHeld: 0, todayLogged: true, lastLoggedDay: null },
          coins: { balance: 40, nextExpiry: null },
        },
      });
    }
    if (request.method === 'POST') {
      const goalId = request.path.split('/')[2]!;
      if (!deposits.has(request.key!))
        deposits.set(request.key!, { goalId, amountPaise: body.amountPaise as number });
      const savedPaise = [...deposits.values()]
        .filter((d) => d.goalId === goalId)
        .reduce((sum, d) => sum + d.amountPaise, 0);
      return json(201, {
        deposit: { id: 'd', amountPaise: body.amountPaise, depositDate: body.depositDate },
        goal: { id: goalId, name: 'Trip', savedPaise },
        milestonesCrossed: [],
        coinsAwarded: 0,
        levelChange: null,
      });
    }
    const cursor = url.searchParams.get('cursor');
    const [cursorEpoch, after] = cursor ? cursor.slice(1).split(':').map(Number) : [epoch, 0];
    if (cursorEpoch !== epoch) return answer(410, {}, 'cursor_expired');
    const newer = [...entries.values()]
      .filter((r) => r.changeSeq > after!)
      .sort((a, b) => a.changeSeq - b.changeSeq);
    const page = newer.slice(0, Math.min(pageSize, Number(url.searchParams.get('limit'))));
    return json(200, {
      changes: page.map(change),
      nextCursor: `c${epoch}:${page.at(-1)?.changeSeq ?? after}`,
      hasMore: newer.length > page.length,
      syncEpoch: epoch,
      windowStart: null,
    });
  }

  async function fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const body = request.method === 'POST' ? await request.json() : {};
    const sent: SentRequest = {
      method: request.method,
      path: url.pathname,
      events: body.events ?? [],
      key: request.headers.get('idempotency-key'),
    };
    requests.push(sent);
    const next = faults.shift();
    const fault = next ? next(sent) : always?.(sent);
    if (fault instanceof Response) return fault;
    if (fault === 'network') throw new TypeError('Network request failed');
    const response = fault === 'hang' ? null : handle(sent, body, url);
    if (fault === 'commit-then-drop') throw new TypeError('Network request failed');
    if (fault === 'hang' || fault === 'commit-then-hang') {
      onHang?.();
      return new Promise<Response>(() => undefined);
    }
    return response!;
  }

  return {
    fetch,
    entries,
    /** Goal deposits by idempotency key. */
    deposits,
    /** "No spend today" marker ids by day. */
    marks,
    requests,
    pushes: () => requests.filter((r) => r.method === 'POST' && r.path === '/entries'),
    live: () => [...entries.values()].filter((r) => !r.deleted),
    /** The next request gets this fault; call again for the one after it. */
    next: (fault: Fault | ((request: SentRequest) => Fault)) =>
      faults.push(typeof fault === 'function' ? fault : () => fault),
    /** Every request without a `next` fault gets this one, until it's cleared. */
    always: (fault?: (request: SentRequest) => Fault) => {
      always = fault;
    },
    /** Resolves when a request reaches a hang fault. */
    hung: () => new Promise<void>((resolve) => (onHang = resolve)),
    setPageSize: (size: number) => {
      pageSize = size;
    },
    /** A point-in-time restore: the server forgets `lost`, and the epoch goes up (§13). */
    restore(lost: string[]) {
      lost.forEach((id) => entries.delete(id));
      epoch += 1;
    },
  };
}

export type FakeServer = ReturnType<typeof fakeServer>;

export interface Phone {
  db: LocalDb;
  store: OutboxStore;
  engine: SyncEngine;
  onStuck: jest.Mock;
  /** The process dies: nothing it was doing goes on, and the database file stays as it was. */
  kill: () => void;
  /** The process dies just before its nth database statement from now; `kill` then clears up. */
  dieAtStatement: (n: number) => void;
  /** Database statements since the app was opened. */
  statements: () => number;
  /** Opens the app again on the same file, as OutboxProvider's `startOutbox` does. */
  relaunch: () => Promise<void>;
  /** Syncs until nothing is waiting, moving the clock past each back-off. */
  drain: () => Promise<SyncOutcome>;
  statuses: () => string[];
}

/** Clears every phone's storage: call before each test. */
export async function resetPhones() {
  testing.reset();
  await SecureStore.deleteItemAsync(DB_KEY);
}

/**
 * One phone with the app open. `file` names its database (the local user id): two phones of one
 * account need two names here, because both live in the one test process.
 */
export async function startPhone(options: {
  server: Pick<FakeServer, 'fetch'>;
  now: () => number;
  wait: (until: number) => void;
  file?: string;
  random?: () => number;
}): Promise<Phone> {
  const file = options.file ?? '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';
  const onStuck = jest.fn();
  let close: () => void;
  let statements = 0;
  let diesAt = Infinity;

  async function launch() {
    const opened = await openUserDatabase(file);
    if (opened.reset) throw new Error('the phone lost its database');
    const client = opened.db.$client;
    const prepare = client.prepareSync.bind(client);
    statements = 0;
    diesAt = Infinity;
    client.prepareSync = (source: string) => {
      statements += 1;
      if (statements >= diesAt) throw new Error('killed');
      return prepare(source);
    };
    close = () => {
      try {
        client.execSync('ROLLBACK'); // as SQLite does with a transaction the process left open
      } catch {
        // None was open.
      }
      opened.close();
    };
    phone.db = opened.db;
    phone.store = createOutboxStore(opened.db, { now: options.now });
    phone.engine = createSyncEngine({
      db: opened.db,
      api: createClient<paths>({ baseUrl: 'https://api.test', fetch: options.server.fetch }),
      store: phone.store,
      deviceId: () => file,
      now: options.now,
      random: options.random ?? (() => 0.5),
      onStuck,
    });
    phone.engine.recover();
  }

  const phone = {
    onStuck,
    kill: () => close(),
    dieAtStatement: (n) => {
      diesAt = statements + n;
    },
    statements: () => statements,
    relaunch: launch,
    async drain() {
      let outcome = await phone.engine.sync();
      for (let i = 0; i < 60 && outcome.state === 'waiting'; i += 1) {
        options.wait(outcome.retryAt);
        outcome = await phone.engine.sync();
      }
      return outcome;
    },
    statuses: () =>
      phone.db
        .select({ status: outbox.status })
        .from(outbox)
        .orderBy(outbox.seq)
        .all()
        .map((e) => e.status),
  } as Phone;
  await launch();
  return phone;
}
