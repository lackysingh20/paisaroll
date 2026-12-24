/**
 * An app update over data an older version saved (offline-sync.md §16 scenario 21). Every shape in
 * docs/engineering/local-storage.md still loads, or is replaced with nothing lost. The old data is
 * written here by hand, as that version wrote it, so a change to today's code can't change it too.
 */
import * as SecureStore from 'expo-secure-store';
import * as ExpoSQLite from 'expo-sqlite';
import { createMMKV } from 'react-native-mmkv';

import type { SqliteMock } from '../../../__mocks__/expo-sqlite';

import { getPendingReferral } from '@/core/auth/referral';
import { cachedConfig } from '@/core/config';
import { hapticsEnabled } from '@/core/prefs';
import { loadSignedOutNotice } from '@/core/session/signed-out-notice';
import { loadDeviceId, resetDeviceIdForTests } from '@/core/api/device';
import { createSecureTokenStore } from '@/core/api/token-store';
import { fakeServer, startPhone } from '@/core/outbox/testing/sync-harness';
import { loadVisit } from '@/features/home/model/what-changed';
import {
  inviteCardSeen,
  levelUpShown,
  promptDue,
  readOpened,
  remindersMoment,
} from '@/features/home/model/prompts';
import { hasSeenIntro } from '@/features/intro/model/introSeen';
import { loadDraft, resetDraftStoreForTests } from '@/features/quiz/model/draft-store';
import { pendingCoins } from '@/features/rewards/model/pending';
import { lastExportId } from '@/features/you/data/account';

import { openUserDatabase } from '.';
import migrations from './migrations';
import { SHIPPED } from './testing/shipped-migrations';

const { testing } = ExpoSQLite as unknown as SqliteMock;

// The app's tsconfig has no Node types.
declare const __dirname: string;
/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require('node:fs') as {
  readFileSync(file: string, encoding: 'utf8'): string;
  readdirSync(dir: string, options: { recursive: true }): string[];
};
const path = require('node:path') as {
  join(...parts: string[]): string;
  resolve(...parts: string[]): string;
};
/* eslint-enable @typescript-eslint/no-require-imports */

const USER = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';
const DB_KEY_HEX = 'ab'.repeat(32);
const NOW = Date.parse('2026-12-20T08:00:00.000Z');
const id = (n: number) => `0193a8f2-0000-7000-8000-${String(n).padStart(12, '0')}`;

/** The database as the app left it after running the first `count` shipped migrations. */
async function oldDatabase(count = SHIPPED.length) {
  await SecureStore.setItemAsync('paisaroll.dbkey.v1', DB_KEY_HEX);
  createMMKV({ id: 'paisaroll.db' }).set('owner', USER);
  const file = ExpoSQLite.openDatabaseSync(`user-${USER}.db`);
  file.execSync(`PRAGMA key = "x'${DB_KEY_HEX}'";`);
  file.execSync(
    'CREATE TABLE __drizzle_migrations (id SERIAL PRIMARY KEY, hash text NOT NULL, created_at numeric);',
  );
  for (const { sql, when } of SHIPPED.slice(0, count)) {
    for (const statement of sql.split('--> statement-breakpoint')) file.execSync(statement);
    file.execSync(`INSERT INTO __drizzle_migrations (hash, created_at) VALUES ('', ${when});`);
  }
  return file;
}

/** Entries and events in every state, as the first version (0000) stored them. */
async function databaseWithEverything() {
  const file = await oldDatabase(1);
  const entry = (n: number, state: string, version: number | null, reject: string | null = null) =>
    file.execSync(
      `INSERT INTO entries VALUES ('${id(n)}', 'expense', ${n * 1000}, 'food', NULL, 'chai',
        '2026-12-19', 'manual', ${NOW}, ${version}, ${version}, 0, '${state}', ${
          reject ? `'${reject}'` : 'NULL'
        });`,
    );
  const event = (
    n: number,
    entity: string,
    op: string,
    payload: object | null,
    status: string,
    attempts = 0,
  ) =>
    file.execSync(
      `INSERT INTO outbox (event_id, entity_id, op, base_version, payload, occurred_at, status, attempts)
       VALUES ('${id(100 + n)}', '${entity}', '${op}', ${op === 'entry.update' ? 1 : 'NULL'},
        ${payload ? `'${JSON.stringify(payload)}'` : 'NULL'}, ${NOW}, '${status}', ${attempts});`,
    );
  const create = (n: number) => ({
    type: 'expense',
    amountPaise: n * 1000,
    category: 'food',
    note: 'chai',
    entryDate: '2026-12-19',
    source: 'manual',
  });
  entry(1, 'synced', 1);
  entry(2, 'pending', null);
  event(2, id(2), 'entry.create', create(2), 'queued');
  entry(3, 'pending', null);
  event(3, id(3), 'entry.create', create(3), 'inflight', 1);
  entry(4, 'pending', null);
  event(4, id(4), 'entry.create', create(4), 'stuck', 5);
  entry(5, 'rejected', null, 'cycle_closed');
  event(5, id(5), 'entry.create', create(5), 'rejected', 1);
  event(6, id(6), 'day.no_spend', { day: '2026-12-20' }, 'queued');
  event(7, id(7), 'goal.deposit', { amountPaise: 50_000, depositDate: '2026-12-20' }, 'queued');
  file.execSync(`INSERT INTO sync_meta VALUES (1, '${USER}', NULL, 1, ${NOW}, ${NOW});`);
  file.execSync(
    `INSERT INTO snapshots VALUES ('coins', '{"balance":40,"nextExpiry":null}', ${NOW});`,
  );
  file.closeSync();
}

async function openAndSync() {
  let clock = NOW;
  const server = fakeServer({ now: () => clock });
  const phone = await startPhone({
    server,
    file: USER,
    now: () => clock,
    wait: (until) => (clock = until),
  });
  const before = {
    shown: phone.store.listEntries({ from: '2026-12-01', to: '2026-12-31' }).map((e) => e.id),
    status: phone.store.status(),
    coins: phone.store.snapshot<{ balance: number; pendingCoins?: number }>('coins')!.value,
  };
  const outcome = await phone.drain();
  const after = phone.store.status();
  phone.kill();
  return { server, before, outcome, after };
}

beforeEach(async () => {
  testing.reset();
  resetDeviceIdForTests();
  resetDraftStoreForTests();
});

describe('the encrypted database', () => {
  it('an update with changes waiting: every one is still there and syncs once', async () => {
    await databaseWithEverything();
    const { server, before, outcome, after } = await openAndSync();
    expect(before.shown.sort()).toEqual([1, 2, 3, 4, 5].map(id));
    expect(before.status).toMatchObject({ pending: 5, rejected: 1, stuck: 0 });
    expect(outcome).toEqual({ state: 'done' });
    expect(server.live().map((e) => [e.id, e.fields.amountPaise])).toEqual([
      [id(2), 2000],
      [id(3), 3000],
      [id(4), 4000],
    ]);
    expect([...server.marks]).toEqual([['2026-12-20', id(6)]]);
    expect([...server.deposits.keys()]).toEqual([id(107)]);
    expect(after).toMatchObject({ pending: 0, rejected: 1, stuck: 0 });
  });

  it('coins saved before `pendingCoins` was added (20 Dec) still read', async () => {
    await databaseWithEverything();
    const { before } = await openAndSync();
    expect(before.coins).toEqual({ balance: 40, nextExpiry: null });
    expect(pendingCoins(before.coins.pendingCoins, 0)).toBe(0);
  });

  describe('a later version that changes the schema', () => {
    const next = {
      idx: 1,
      version: '6',
      when: 1_900_000_000_000,
      tag: '0001_next',
      breakpoints: true,
    };
    const withMigration = (sql: string) => {
      migrations.journal.entries.push(next);
      (migrations.migrations as Record<string, string>).m0001 = sql;
    };
    afterEach(() => {
      migrations.journal.entries = migrations.journal.entries.filter((e) => e.idx !== 1);
      delete (migrations.migrations as Record<string, string>).m0001;
    });

    it('runs only what is new, and the waiting changes survive and send', async () => {
      await databaseWithEverything();
      withMigration('ALTER TABLE `outbox` ADD `added_later` text;');
      const { server, before, outcome } = await openAndSync();
      expect(before.status.pending).toBe(5);
      expect(outcome).toEqual({ state: 'done' });
      expect(server.live()).toHaveLength(3);
    });

    it('a migration that fails changes nothing: the next version opens it with the data', async () => {
      await databaseWithEverything();
      withMigration(
        'ALTER TABLE `outbox` ADD `added_later` text;\n--> statement-breakpoint\nNOT SQL;',
      );
      await expect(openUserDatabase(USER)).rejects.toThrow();
      withMigration('ALTER TABLE `outbox` ADD `added_later` text;');
      migrations.journal.entries.pop();
      const { before } = await openAndSync();
      expect(before.status.pending).toBe(5);
    });
  });

  it('no migration that phones have run was changed or removed', () => {
    const inApp = migrations.journal.entries.map((e) => ({
      tag: e.tag,
      when: e.when,
      sql: (migrations.migrations as Record<string, string>)[`m${String(e.idx).padStart(4, '0')}`],
    }));
    expect(inApp.slice(0, SHIPPED.length)).toEqual(SHIPPED);
  });
});

describe('secure storage', () => {
  it('session.v1 with and without a user id (before 12 Dec): both load', async () => {
    const old = { accessToken: 'a', accessExpiresAt: NOW, refreshToken: 'r' };
    await SecureStore.setItemAsync('paisaroll.session.v1', JSON.stringify(old));
    expect(await createSecureTokenStore().load()).toEqual(old);
    await SecureStore.setItemAsync(
      'paisaroll.session.v1',
      JSON.stringify({ ...old, userId: USER }),
    );
    expect(await createSecureTokenStore().load()).toEqual({ ...old, userId: USER });
  });

  it('device.v1 keeps the same device id', async () => {
    await SecureStore.setItemAsync('paisaroll.device.v1', id(9));
    expect(await loadDeviceId()).toBe(id(9));
  });

  it('signedOutNotice.v1', async () => {
    const notice = { reason: 'account_deleted', scheduledFor: '2027-01-19' };
    await SecureStore.setItemAsync('paisaroll.signedOutNotice.v1', JSON.stringify(notice));
    expect(await loadSignedOutNotice()).toEqual(notice);
  });
});

describe('MMKV', () => {
  it('config: appConfig.v1', () => {
    const config = { minSupportedVersion: '1.0.0', values: { 'consent.terms.version': '1' } };
    createMMKV({ id: 'paisaroll.config' }).set('appConfig.v1', JSON.stringify(config));
    expect(cachedConfig()).toEqual(config);
  });

  it('home: the last visit and the one-time prompts', () => {
    const home = createMMKV({ id: 'paisaroll.home' });
    const visit = { userId: USER, day: '2026-12-19', coins: 40, streak: 3, pendingIds: [id(2)] };
    home.set('lastVisit', JSON.stringify(visit));
    home.set(`prompt.firstSpend.${USER}`, 'due');
    home.set(`prompt.analyticsCard.${USER}`, 'done');
    home.set(`prompt.notifPrimeAgain.${USER}`, 'done');
    home.set(`seen.monthlyRead.${USER}`, '2026-12-01');
    home.set(`seen.inviteCard.${USER}`, true);
    expect(loadVisit()).toEqual(visit);
    expect(promptDue(USER, 'firstSpend')).toBe(true);
    expect(promptDue(USER, 'analyticsCard')).toBe(false);
    expect(remindersMoment(USER)).toBe('reminders_prompt_retry');
    expect(readOpened(USER, '2026-12-01')).toBe(true);
    expect(inviteCardSeen(USER)).toBe(true);
  });

  it('home: a level-up shown before 22 Dec, when only the last one was kept, isn’t shown again', () => {
    createMMKV({ id: 'paisaroll.home' }).set(`seen.levelUp.${USER}`, 'assessment-1');
    expect(levelUpShown(USER, 'assessment-1')).toBe(true);
    expect(levelUpShown(USER, 'assessment-2')).toBe(false);
  });

  it('quiz: draft v1', async () => {
    const draft = {
      v: 1,
      answers: {
        age: { kind: 'years', years: 29 },
        city: { kind: 'other' },
        salary: { kind: 'amount', paise: 5_000_000 },
        lifestyle: { kind: 'unknown' },
        emis: { kind: 'none' },
        selfHealth: 'no',
        familyHealth: 'na',
      },
      step: 3,
      finished: false,
      updatedAt: NOW,
    };
    await SecureStore.setItemAsync('paisaroll.quizDraftKey', 'k'.repeat(32));
    createMMKV({ id: 'paisaroll.quiz' }).set('draft', JSON.stringify(draft));
    expect(await loadDraft(NOW + 1000)).toEqual(draft);
  });

  it('the single flags', () => {
    createMMKV({ id: 'paisaroll.onboarding' }).set('introSeen', '1');
    createMMKV({ id: 'paisaroll.prefs' }).set('haptics.enabled', false);
    createMMKV({ id: 'paisaroll.referral' }).set('pending', 'ASHA2345');
    createMMKV({ id: 'paisaroll.you' }).set(`export.${USER}`, id(8));
    expect(hasSeenIntro()).toBe(true);
    expect(hapticsEnabled()).toBe(false);
    expect(getPendingReferral()).toBe('ASHA2345');
    expect(lastExportId(USER)).toBe(id(8));
  });
});

it('every store and secure-storage key in the app is in docs/engineering/local-storage.md', () => {
  const root = path.resolve(__dirname, '../..');
  const doc = fs.readFileSync(
    path.resolve(root, '../../../docs/engineering/local-storage.md'),
    'utf8',
  );
  const used = new Set<string>();
  for (const file of fs.readdirSync(root, { recursive: true })) {
    if (!/\.tsx?$/.test(file) || /\.test\.|testing\//.test(file)) continue;
    const source = fs.readFileSync(path.join(root, file), 'utf8');
    if (!/createMMKV|SecureStore/.test(source)) continue;
    for (const [, key] of source.matchAll(/'(paisaroll\.[\w.]+)'/g)) used.add(key!);
  }
  expect(used.size).toBeGreaterThan(10);
  expect([...used].filter((key) => !doc.includes(`\`${key}\``))).toEqual([]);
});
