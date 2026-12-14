import { getExport, requestExport } from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { beforeEach, describe, expect, it } from 'vitest';
import { DAY_MS, HOUR_MS } from '../../src/core/clock';
import { buildJobDeps, type JobDeps } from '../../src/core/deps';
import type { JobsConfig } from '../../src/core/env';
import { eraseDueAccounts, requestDeletion } from '../../src/modules/privacy';
import { ERASED_TABLES, KEPT, KEPT_UNLINKED } from '../../src/modules/privacy/erasure';
import { EXPORTED_TABLES, NOT_EXPORTED } from '../../src/modules/privacy/export-document';
import { runExports } from '../../src/modules/privacy/export-service';
import { FakeExportStore } from '../support/export-store';
import { expectContract, useHarness } from '../support/harness';
import { answers, assertNoScoreNames, insertEntry, rs } from './domain/helpers';

const store = new FakeExportStore();
const h = useHarness({ exportStore: store });
// The harness empties the database before each test; empty the bucket too.
beforeEach(() => {
  store.objects.clear();
  store.deleted.length = 0;
});
const PHONE = '+919876543210';
const OTHER = '+919811111111';

function jobDeps(
  options: { store?: FakeExportStore | null; notices?: [string, string][] } = {},
): JobDeps {
  const { config } = h.deps;
  const jobs: JobsConfig = {
    appEnv: config.appEnv,
    logLevel: config.logLevel,
    gcpProjectId: config.gcpProjectId,
    version: config.version,
    keys: { phoneHmac: config.keys.phoneHmac, phoneEncryption: config.keys.phoneEncryption },
    exportsBucket: undefined,
  };
  return buildJobDeps({
    config: jobs,
    db: h.db,
    logger: h.deps.logger,
    clock: h.clock,
    exportStore: options.store === undefined ? store : options.store,
    exportReadyNotice: async (userId, id) => {
      options.notices?.push([userId, id]);
    },
  });
}

type Me = Awaited<ReturnType<typeof h.signIn>>;

/** A fresh export code for the signed-in user, sent from the app. */
async function exportProof(me: Me, phone = PHONE, purpose = 'export') {
  h.clock.advance(31_000);
  const sent = await h.sendOtp(phone, me.deviceId, { purpose }, me.tokens.accessToken);
  expect(sent.status).toBe(202);
  return { otpRequestId: sent.body.otpRequestId, code: h.sender.lastCodeFor(phone)! };
}

async function askForExport(me: Me, phone = PHONE) {
  return h.call('POST', '/privacy/export', {
    token: me.tokens.accessToken,
    body: await exportProof(me, phone),
  });
}

const read = (me: Me, id: string) =>
  h.call('GET', `/privacy/export/${id}`, { token: me.tokens.accessToken });

async function setConfigValues(values: Record<string, number>) {
  const [live] = await h.db.select().from(schema.appConfig);
  await h.db.insert(schema.appConfig).values({
    ...live!,
    version: 2,
    values: { ...live!.values, ...values },
    reason: 'test',
  });
}

describe('POST /privacy/export', () => {
  it('queues an export, ready within 72 hours, with a fresh export code', async () => {
    const me = await h.signIn(PHONE);
    const res = await askForExport(me);
    expectContract(res, requestExport, 202);
    expect(res.body.requestedAt).toBe(h.clock.now().toISOString());
    expect(res.body).toMatchObject({
      status: 'queued',
      readyBy: new Date(h.clock.now().getTime() + 72 * HOUR_MS).toISOString(),
      downloadUrl: null,
      downloadExpiresAt: null,
    });
    const audit = await h.db.select().from(schema.auditLog);
    expect(audit).toMatchObject([
      {
        action: 'privacy.export_requested',
        targetUserId: me.user.id,
        details: { privacyRequestId: res.body.id },
      },
    ]);
  });

  it('refuses a wrong code and a code sent for another purpose', async () => {
    const me = await h.signIn(PHONE);
    const proof = await exportProof(me);
    const wrong = await h.call('POST', '/privacy/export', {
      token: me.tokens.accessToken,
      body: { ...proof, code: proof.code === '000000' ? '000001' : '000000' },
    });
    expectContract(wrong, requestExport, 400);
    expect(wrong.body.error).toMatchObject({ code: 'otp_invalid', attemptsLeft: 2 });

    const deleteCode = await exportProof(me, PHONE, 'delete');
    const withDelete = await h.call('POST', '/privacy/export', {
      token: me.tokens.accessToken,
      body: deleteCode,
    });
    expectContract(withDelete, requestExport, 410);
    expect(await h.db.select().from(schema.privacyRequests)).toEqual([]);
  });

  it('returns the open export instead of starting a second one (PQ-50)', async () => {
    const me = await h.signIn(PHONE);
    const first = await askForExport(me);
    const again = await askForExport(me);
    expectContract(again, requestExport, 202);
    expect(again.body.id).toBe(first.body.id);

    await runExports(jobDeps());
    // Past the 3-sends-in-10-minutes limit on codes.
    h.clock.advance(10 * 60_000);
    const whileReady = await askForExport(me);
    expect(whileReady.body).toMatchObject({ id: first.body.id, status: 'ready' });

    h.clock.advance(7 * DAY_MS);
    // The tokens have expired by now; sign in again on the same install.
    const back = await h.signIn(PHONE, { deviceId: me.deviceId });
    const after = await askForExport(back);
    expect(after.body.id).not.toBe(first.body.id);
    expect(after.body.status).toBe('queued');
  });

  it('is refused while the account waits for deletion (restricted session)', async () => {
    const me = await h.signIn(PHONE);
    await requestDeletion(h.deps, me.user.id, 'under_18');
    const back = await h.signIn(PHONE, { deviceId: me.deviceId });
    const res = await h.call('POST', '/privacy/export', {
      token: back.tokens.accessToken,
      body: { otpRequestId: '00000000-0000-4000-8000-000000000000', code: '123456' },
    });
    // Not declared on the route yet (contract request C1), so the body is checked directly.
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('deletion_scheduled');
  });
});

describe('the export job and GET /privacy/export/{id}', () => {
  it('builds the file, then serves a short-lived link for 7 days', async () => {
    const me = await h.signIn(PHONE);
    const asked = await askForExport(me);
    const notices: [string, string][] = [];
    expect(await runExports(jobDeps({ notices }))).toEqual({ built: 1, expired: 0, failed: 0 });
    expect(notices).toEqual([[me.user.id, asked.body.id]]);

    const readyAt = h.clock.now().getTime();
    const res = await read(me, asked.body.id);
    expectContract(res, getExport, 200);
    expect(res.body).toMatchObject({
      status: 'ready',
      downloadUrl: `https://storage.example/${asked.body.id}.json?expires=900&file=paisaroll-data.json`,
      downloadExpiresAt: new Date(readyAt + 7 * DAY_MS).toISOString(),
    });
    expect(store.file(asked.body.id)).toBeDefined();

    // Near the end, the link never outlives the file.
    h.clock.set(new Date(readyAt + 7 * DAY_MS - 60_000).toISOString());
    const back = await h.signIn(PHONE, { deviceId: me.deviceId });
    const late = await read(back, asked.body.id);
    const left = Math.floor((readyAt + 7 * DAY_MS - h.clock.now().getTime()) / 1000);
    expect(left).toBeLessThan(60);
    expect(late.body.downloadUrl).toContain(`?expires=${left}&`);

    // Past the window it reads as expired at once, and the next run deletes the file.
    h.clock.advance(60_000);
    const expired = await read(back, asked.body.id);
    expectContract(expired, getExport, 200);
    expect(expired.body).toMatchObject({
      status: 'expired',
      downloadUrl: null,
      downloadExpiresAt: null,
    });
    expect(await runExports(jobDeps())).toEqual({ built: 0, expired: 1, failed: 0 });
    expect(store.file(asked.body.id)).toBeUndefined();
    const [row] = await h.db.select().from(schema.privacyRequests);
    expect(row?.status).toBe('expired');
  });

  it('uses export.ready_hours and export.download_days from the live config', async () => {
    await setConfigValues({ 'export.ready_hours': 24, 'export.download_days': 3 });
    const me = await h.signIn(PHONE);
    const asked = await askForExport(me);
    expect(asked.body.readyBy).toBe(new Date(h.clock.now().getTime() + 24 * HOUR_MS).toISOString());
    await runExports(jobDeps());
    const res = await read(me, asked.body.id);
    expect(res.body.downloadExpiresAt).toBe(
      new Date(h.clock.now().getTime() + 3 * DAY_MS).toISOString(),
    );
  });

  it("answers 404 for another user's export", async () => {
    const me = await h.signIn(PHONE);
    const asked = await askForExport(me);
    const other = await h.signIn(OTHER);
    const res = await read(other, asked.body.id);
    expectContract(res, getExport, 404);
  });

  it('keeps a failed build queued and builds it on the next run', async () => {
    const me = await h.signIn(PHONE);
    const asked = await askForExport(me);
    store.failNextPut();
    expect(await runExports(jobDeps())).toEqual({ built: 0, expired: 0, failed: 1 });
    expect(h.logs.lines.some((l) => l.includes('"code":"privacy_export_failed"'))).toBe(true);
    expect((await read(me, asked.body.id)).body.status).toBe('queued');
    expect(await runExports(jobDeps())).toEqual({ built: 1, expired: 0, failed: 0 });
  });

  it('fails the run, and keeps exports queued, when no bucket is configured', async () => {
    const me = await h.signIn(PHONE);
    const asked = await askForExport(me);
    expect(await runExports(jobDeps({ store: null }))).toEqual({ built: 0, expired: 0, failed: 1 });
    expect(h.logs.lines.some((l) => l.includes('"code":"exports_not_configured"'))).toBe(true);
    expect((await read(me, asked.body.id)).body.status).toBe('queued');
  });

  it("deletes an erased account's export file on the next run", async () => {
    // A download window longer than the deletion wait, so only the erasure can end it.
    await setConfigValues({ 'export.download_days': 60 });
    const me = await h.signIn(PHONE);
    const asked = await askForExport(me);
    await runExports(jobDeps());
    await requestDeletion(h.deps, me.user.id, 'under_18');
    h.clock.set('2027-01-04T19:00:00.000Z');
    expect(await eraseDueAccounts(jobDeps())).toEqual({ erased: 1, failed: 0 });
    expect(await runExports(jobDeps())).toEqual({ built: 0, expired: 1, failed: 0 });
    expect(store.file(asked.body.id)).toBeUndefined();
  });
});

describe('the export file (retention.md §8)', () => {
  it('holds the account data and consent history, and no score-like field', async () => {
    const me = await h.signIn(PHONE);
    const token = me.tokens.accessToken;
    await h.call('PATCH', '/me', { token, body: { name: 'Asha', email: 'asha@example.com' } });
    const quiz = await h.call('PUT', '/profile/financial', {
      token,
      body: { answers: answers(), source: 'quiz', baseVersion: null },
    });
    expect(quiz.status).toBe(200);
    await insertEntry(h, me.user.id, { amountPaise: rs(250), entryDate: '2026-12-06' });
    const [assessment] = await h.db.select().from(schema.assessments);
    // What the engine keeps for audit must never leave: check it is really there to leave out.
    expect(Object.keys(assessment!.internal).join()).toMatch(/score/i);

    const asked = await askForExport(me);
    await runExports(jobDeps());
    const file = store.file(asked.body.id);

    expect(file.profile).toMatchObject({ name: 'Asha', email: 'asha@example.com' });
    expect(file.profile.phone).not.toContain('9876543210');
    expect(file.profile.phone).toMatch(/210$/);
    expect(file.moneyIdentity.history).toMatchObject([
      { identity: 'The Grinder', provisional: false },
    ]);
    expect(file.moneyIdentity.howItIsWorkedOut).toMatch(/quiz answers/);
    expect(file.quizAnswers).toHaveLength(1);
    expect(file.entries).toMatchObject([
      { amountPaise: rs(250), category: 'food', date: '2026-12-06' },
    ]);
    expect(file.consentHistory.map((c: { type: string }) => c.type).sort()).toEqual([
      'account_updates',
      'terms_privacy',
    ]);
    expect(file.processors.map((p: { name: string }) => p.name)).toContain('Google Cloud');
    expect(file.privacyRequests).toMatchObject([{ kind: 'export', status: 'queued' }]);

    assertNoScoreNames(file);
    const text = JSON.stringify(file);
    for (const value of Object.values(assessment!.internal)) {
      if (typeof value === 'object' && value !== null) {
        expect(text).not.toContain(JSON.stringify(value));
      }
    }
    for (const secret of ['tokenHash', 'phoneHmac', 'phoneEnc', 'expoPushToken', 'internal']) {
      expect(text).not.toContain(`"${secret}"`);
    }
  });

  it('gives no detail of invited friends', async () => {
    const me = await h.signIn(PHONE);
    const friend = await h.signIn(OTHER, { referralCode: me.user.referralCode });
    await h.call('PATCH', '/me', {
      token: friend.tokens.accessToken,
      body: { name: 'Ravi' },
    });
    await h.db.insert(schema.referrals).values({
      referrerId: me.user.id,
      friendId: friend.user.id,
      attribution: 'typed',
    });
    const asked = await askForExport(me);
    await runExports(jobDeps());
    const file = store.file(asked.body.id);
    expect(file.referrals).toEqual({
      joinedWithAnInvite: false,
      invitesSent: [{ status: 'joined', attribution: 'typed', createdAt: expect.any(String) }],
    });
    expect(JSON.stringify(file)).not.toContain(friend.user.id);
    expect(JSON.stringify(file)).not.toContain('Ravi');
  });

  it('covers every user-linked table, or says why one is left out (guard)', () => {
    const covered = new Set([...EXPORTED_TABLES, ...Object.keys(NOT_EXPORTED)]);
    expect([...ERASED_TABLES, ...KEPT, ...KEPT_UNLINKED].filter((t) => !covered.has(t))).toEqual(
      [],
    );
  });
});
