import { randomUUID } from 'node:crypto';
import { journey } from './lib/journey.mjs';

/**
 * The local stack has no exports bucket, so the file itself can't be built here: the request stays
 * queued (core/env.ts, EXPORTS_BUCKET). privacy-export.test.ts checks the file with a fake store.
 */
await journey('J14: asking for a copy of my data', { startOn: 10 }, async (j) => {
  const { check, stack } = j;
  const m = j.member();
  await m.onboard();
  await stack.tomorrow();

  j.step('step 1: a fresh code, ready within 72 hours');
  const login = { otpRequestId: randomUUID(), code: '246810' };
  await m.refused('POST', '/privacy/export', 410, 'otp_expired', login);
  const request = await m.call('POST', '/privacy/export', 202, await m.proof('export'));
  check.equal('queued', [request.status, request.downloadUrl], ['queued', null]);
  check.equal(
    '72 hours',
    Date.parse(request.readyBy) - Date.parse(request.requestedAt),
    72 * 3_600_000,
  );

  j.step('step 4: one at a time');
  await stack.tomorrow();
  const second = await m.call('POST', '/privacy/export', 202, await m.proof('export'));
  check.equal('the same request', second.id, request.id);

  j.step('the hourly job leaves it queued, and nobody else can see it');
  // Without EXPORTS_BUCKET the job says so and exits 1, so its alert can see that a copy is waiting.
  const job = await stack.jobs('privacy-requests').catch((err) => err);
  check.ok('it says there is no bucket', /exports_not_configured/.test(job?.stdout), () => job);
  check.equal('still queued', (await m.get(`/privacy/export/${request.id}`)).status, 'queued');
  const other = j.member(1);
  await other.signUp();
  await other.refused('GET', `/privacy/export/${request.id}`, 404, 'not_found');
});
