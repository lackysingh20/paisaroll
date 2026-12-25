import { addDays } from './lib/dates.mjs';
import { CODE } from './lib/stack.mjs';
import { journey } from './lib/journey.mjs';

await journey('J13: deleting the account', { startOn: 10 }, async (j) => {
  const { check, stack } = j;
  const m = j.member();
  await m.onboard();
  await m.log(m.spend(240, 'food'));
  const { id } = m.me;

  await stack.tomorrow();
  const day = stack.today();
  const due = `${addDays(day, 29)}T18:30:00.000Z`; // 00:00 IST on day 30

  j.step('steps 3-4: a fresh code, then every session ends');
  const request = await m.call('POST', '/privacy/delete', 202, await m.proof('delete'));
  check.equal(
    'it is scheduled for day 30',
    [request.status, request.scheduledFor],
    ['scheduled', due],
  );
  await m.refused('GET', '/me', 401, 'session_revoked');

  j.step('signing in again offers to keep the account, and nothing else');
  await stack.tomorrow();
  const back = await m.signIn();
  check.equal('the date is shown', [back.user.id, back.user.deletionScheduledFor], [id, due]);
  await m.refused('GET', '/tracker/summary', 403, 'deletion_scheduled');
  check.equal('kept', (await m.call('POST', '/privacy/delete/cancel', 200)).status, 'cancelled');
  check.equal('the data is there', (await m.get('/entries')).changes.length, 1);
  await m.refused('POST', '/privacy/delete/cancel', 404, 'not_found');

  j.step('step 6: the same from the website');
  await stack.tomorrow();
  const web = j.member();
  const sent = await web.call('POST', '/web/privacy/delete/otp', 202, { phone: web.phone });
  const again = await web.call('POST', '/web/privacy/delete', 202, {
    phone: web.phone,
    otpRequestId: sent.otpRequestId,
    code: CODE,
  });
  check.equal(
    '30 days from then',
    again.scheduledFor,
    `${addDays(stack.today(), 29)}T18:30:00.000Z`,
  );

  j.step('day 29: still there; day 30: gone');
  const asked = stack.today();
  await stack.moveTo(addDays(asked, 29));
  await stack.jobs('privacy-requests');
  const last = await m.signIn();
  check.equal('the account waits', last.user.id, id);
  await stack.tomorrow();
  await stack.jobs('privacy-requests');
  await m.refused('POST', '/auth/refresh', 401, 'refresh_invalid', {
    refreshToken: m.refreshToken,
    deviceId: m.deviceId,
  });

  j.step('the number can join again, with nothing left of the old account');
  const fresh = j.member();
  const account = await fresh.signUp();
  check.equal('a new account', [account.isNewUser, account.user.id === id], [true, false]);
  check.equal('no entries', (await fresh.get('/entries')).changes, []);
  check.equal('no coins', await fresh.coins(), 0);
  await fresh.refused('GET', '/assessment', 404, 'quiz_not_taken');
});
