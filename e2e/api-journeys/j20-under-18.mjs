import { addDays } from './lib/dates.mjs';
import { answers, journey } from './lib/journey.mjs';

await journey('J20: under 18', { startOn: 10 }, async (j) => {
  const { check, stack } = j;

  j.step('step 2: no tick, no account');
  const young = j.member(1);
  const otpRequestId = await young.sendOtp();
  const consents = await young.consents('terms_privacy', 'account_updates');
  await young.refused(
    'POST',
    '/auth/otp/verify',
    400,
    'age_confirmation_required',
    young.verifyBody(otpRequestId, { consents }),
  );

  j.step('step 3: an account whose age is changed to 17');
  const m = j.member();
  await m.onboard();
  const seventeen = {
    answers: answers((a, known) => (a.age = known(17))),
    source: 'plan_inputs',
    baseVersion: 1,
  };
  await m.refused('PUT', '/profile/financial', 422, 'under_18', seventeen);
  await m.refused('GET', '/me', 401, 'session_revoked');
  const due = `${addDays(stack.today(), 29)}T18:30:00.000Z`; // 00:00 IST on day 30
  await stack.tomorrow();
  const back = await m.signIn();
  check.equal('deletion has started', back.user.deletionScheduledFor, due);
  await m.refused('GET', '/tracker/summary', 403, 'deletion_scheduled');
  await m.call('POST', '/privacy/delete/cancel', 200);
  check.equal('a typo can be put right', (await m.get('/profile/financial')).answers.age.value, 25);
});
