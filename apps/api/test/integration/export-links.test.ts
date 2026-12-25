import { schema } from '@paisaroll/db';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { DAY_MS } from '../../src/core/clock';
import { buildJobDeps } from '../../src/core/deps';
import { PRIVACY_POLICY } from '../../src/core/policy';
import { runExports, toExportDto } from '../../src/modules/privacy/export-service';
import { testJobsConfig } from '../support/config';
import { FakeExportStore } from '../support/export-store';
import { useHarness } from '../support/harness';

/**
 * Who can get a link to an export file, and for how long (retention.md §8, "Delivery" and "Expiry").
 * The file ends 7 days after it is ready, however often it is downloaded: no doc says a download
 * ends it. Building and deleting the file is in privacy-export.test.ts.
 */
const store = new FakeExportStore();
const h = useHarness({ exportStore: store });
beforeEach(() => store.objects.clear());

const PHONE = '+919876543210';
const OTHER = '+919811111111';
const NEW_NUMBER = '+919822222222';
type Me = Awaited<ReturnType<typeof h.signIn>>;

const jobDeps = () =>
  buildJobDeps({
    config: testJobsConfig(),
    db: h.db,
    logger: h.deps.logger,
    clock: h.clock,
    exportStore: store,
    exportReadyNotice: async () => {},
  });
const read = (me: Me, id: string) =>
  h.call('GET', `/privacy/export/${id}`, { token: me.tokens.accessToken });

async function code(me: Me, phone: string, purpose: string) {
  h.clock.advance(31_000);
  const sent = await h.sendOtp(phone, me.deviceId, { purpose }, me.tokens.accessToken);
  expect(sent.status).toBe(202);
  return { otpRequestId: sent.body.otpRequestId, code: h.sender.lastCodeFor(phone)! };
}

/** A signed-in member with an export ready now. */
async function ready(phone = PHONE) {
  const me = await h.signIn(phone);
  const asked = await h.call('POST', '/privacy/export', {
    token: me.tokens.accessToken,
    body: await code(me, phone, 'export'),
  });
  expect(asked.status).toBe(202);
  expect((await runExports(jobDeps())).built).toBe(1);
  return { me, id: asked.body.id as string, readyAt: h.clock.now().getTime() };
}

const seconds = (url: string) => Number(new URL(url).searchParams.get('expires'));

describe('how long a link lasts', () => {
  it('15 minutes, or what is left of the 7 days, and always at least a second', async () => {
    const { id, readyAt } = await ready();
    const [row] = await h.db.select().from(schema.privacyRequests);
    const end = readyAt + 7 * DAY_MS;
    const at = async (left: number) => {
      h.clock.set(new Date(end - left).toISOString());
      return toExportDto(h.deps, row!);
    };
    for (const [left, expected] of [
      [7 * DAY_MS, 900],
      [900_000, 900],
      [899_000, 899],
      [1_000, 1],
    ] as const) {
      const dto = await at(left);
      expect([dto.id, dto.status, seconds(dto.downloadUrl!)]).toEqual([id, 'ready', expected]);
    }
    // Google refuses a link of 0 seconds, so the last moment already reads as expired.
    expect(await at(999)).toMatchObject({ status: 'expired', downloadUrl: null });
  });

  it('a download ends nothing: the member can take the file again until the 7 days are up', async () => {
    const { me, id } = await ready();
    const first = await read(me, id);
    h.clock.advance(5 * 60_000);
    const second = await read(me, id);
    expect(second.body.downloadUrl).toBe(first.body.downloadUrl);
    expect(second.body.downloadExpiresAt).toBe(first.body.downloadExpiresAt);
    expect(store.objects.has(`${id}.json`)).toBe(true);
  });

  it.each(['staging', 'prod'])(
    'the bucket (%s) keeps a file past the window, so a live link never misses it',
    (env) => {
      const tf = readFileSync(
        new URL(`../../../../infra/terraform/envs/${env}/main.tf`, import.meta.url),
        'utf8',
      );
      const bucket = /module "exports_bucket" \{[\s\S]*?\n\}/.exec(tf)?.[0] ?? '';
      const days = Number(/delete_after_days\s*=\s*(\d+)/.exec(bucket)?.[1]);
      expect(days).toBeGreaterThan(PRIVACY_POLICY.exportDownloadDays);
    },
  );
});

describe('one owner', () => {
  it('nobody gets a link without signing in, or to someone else’s file', async () => {
    const { id } = await ready();
    expect((await h.call('GET', `/privacy/export/${id}`)).status).toBe(401);
    const other = await h.signIn(OTHER);
    const theirs = await read(other, id);
    expect(theirs.status).toBe(404);
    // The same answer as for a file that never existed.
    const none = await read(other, '00000000-0000-4000-8000-000000000000');
    expect(theirs.body.error.code).toBe(none.body.error.code);
    expect(theirs.body.error.message).toBe(none.body.error.message);
    expect(JSON.stringify(theirs.body)).not.toContain('storage.example');
  });

  it('an ended session gets no link: signed out, or replaced by a new phone', async () => {
    const { me, id } = await ready();
    h.clock.advance(31_000);
    const newPhone = await h.signIn(PHONE);
    const old = await read(me, id);
    expect([old.status, old.body.error.code]).toEqual([401, 'session_revoked']);
    expect((await read(newPhone, id)).body.downloadUrl).toContain(id);
    await h.call('POST', '/auth/logout', { token: newPhone.tokens.accessToken });
    const out = await read(newPhone, id);
    expect([out.status, out.body.error.code]).toEqual([401, 'session_revoked']);
  });

  it('the file stays with the member when their number moves, and a new holder can’t reach it', async () => {
    const { me, id } = await ready();
    const moved = await h.call('POST', '/me/phone', {
      token: me.tokens.accessToken,
      body: { phone: NEW_NUMBER, ...(await code(me, NEW_NUMBER, 'phone_change')) },
    });
    expect(moved.status).toBe(200);
    h.clock.advance(31_000);
    const holder = await h.signIn(PHONE);
    expect(holder.isNewUser).toBe(true);
    expect((await read(holder, id)).status).toBe(404);
    expect((await read(me, id)).body.downloadUrl).toContain(id);
  });

  it('an account waiting to be erased gets no link', async () => {
    const { me, id } = await ready();
    const asked = await h.call('POST', '/privacy/delete', {
      token: me.tokens.accessToken,
      body: await code(me, PHONE, 'delete'),
    });
    expect(asked.status).toBe(202);
    h.clock.advance(10 * 60_000);
    const back = await h.signIn(PHONE);
    const res = await read(back, id);
    expect(res.status).toBe(403);
    expect(JSON.stringify(res.body)).not.toContain('storage.example');
  });
});

describe('a link is seen by the member only', () => {
  it('it is in no log line, no table and no cache', async () => {
    const { me, id } = await ready();
    const res = await read(me, id);
    expect(res.body.downloadUrl).toContain('storage.example');
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(h.logs.lines.join('\n')).not.toContain('storage.example');
    const rows = [
      ...(await h.db.select().from(schema.privacyRequests)),
      ...(await h.db.select().from(schema.auditLog)),
    ];
    expect(JSON.stringify(rows)).not.toContain('storage.example');
  });
});
