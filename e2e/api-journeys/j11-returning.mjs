import { randomUUID } from 'node:crypto';
import { addDays } from './lib/dates.mjs';
import { journey, rs } from './lib/journey.mjs';

await journey('J11: coming back', { startOn: 10 }, async (j) => {
  const { check, stack } = j;
  const m = j.member();
  await m.onboard();
  await m.log(m.spend(240, 'food'));

  j.step('case A: the refresh token rotates quietly');
  const used = m.refreshToken;
  await m.refresh();
  check.equal('signed in', (await m.get('/me')).id, m.me.id);

  j.step('cases C and D: a new phone signs in with the code alone, and the old one is signed out');
  await stack.tomorrow();
  const phone = j.member();
  const res = await phone.signIn();
  check.equal('the same account', [res.isNewUser, res.user.id], [false, m.me.id]);
  check.known('R2', 'nothing is asked again', res.user.onboarding, {
    quizCompleted: true,
    trackerSetUp: true,
  });
  check.equal('its data is there', (await phone.get('/tracker/summary')).balancePaise, rs(39_760));
  check.equal('one entry to pull', (await phone.get('/entries')).changes.length, 1);
  await m.refused('POST', '/auth/refresh', 401, 'session_revoked', {
    refreshToken: m.refreshToken,
    deviceId: m.deviceId,
  });
  check.equal(
    'one active phone',
    (await phone.get('/devices')).devices.filter((d) => d.active).map((d) => d.deviceId),
    [phone.deviceId],
  );

  j.step('case E: a refresh token used again signs everything out');
  const first = phone.refreshToken;
  await phone.refresh();
  await stack.tomorrow();
  await phone.refused('POST', '/auth/refresh', 401, 'refresh_reused', {
    refreshToken: first,
    deviceId: phone.deviceId,
  });
  await phone.refused('POST', '/auth/refresh', 401, 'session_revoked', {
    refreshToken: phone.refreshToken,
    deviceId: phone.deviceId,
  });
  await m.refused('POST', '/auth/refresh', 401, 'session_revoked', {
    refreshToken: used,
    deviceId: m.deviceId,
  });

  j.step('case B: 30 days without use');
  await stack.tomorrow();
  await phone.signIn();
  const today = stack.today();
  await stack.moveTo(addDays(today, 29));
  await phone.refresh();
  await stack.moveTo(addDays(today, 60));
  await phone.refused('POST', '/auth/refresh', 401, 'refresh_invalid', {
    refreshToken: phone.refreshToken,
    deviceId: phone.deviceId,
  });
  const back = await phone.signIn();
  check.equal('the code is enough', [back.isNewUser, back.user.id], [false, m.me.id]);

  j.step('logging out');
  await phone.call('POST', '/auth/logout', 204, { refreshToken: phone.refreshToken });
  await phone.refused('GET', '/me', 401, 'session_revoked');
  const nobody = j.member();
  await nobody.refused('GET', '/me', 401, 'unauthorized');
  await nobody.refused('POST', '/auth/refresh', 401, 'refresh_invalid', {
    refreshToken: 'x'.repeat(43),
    deviceId: randomUUID(),
  });
});
