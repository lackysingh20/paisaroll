import { getNotificationPrefs, setNotificationPrefs } from '@paisaroll/contracts';
import { describe, expect, it } from 'vitest';
import { expectContract, useHarness } from '../../support/harness';
import { newUser } from './helpers';

const h = useHarness();

const DEFAULTS = {
  daily: true,
  dailyTime: '21:00',
  bills: true,
  salaryDay: true,
  checkin: true,
  goalsLevels: true,
  coinsInvites: true,
};

describe('GET/PUT /notification-prefs (notifications §1.3)', () => {
  it('starts with every switch on and the daily reminder at 21:00', async () => {
    const u = await newUser(h);
    const res = await u.as('GET', '/notification-prefs');
    expectContract(res, getNotificationPrefs, 200);
    expect(res.body).toEqual(DEFAULTS);
  });

  it('saves the switches and the time, and reads them back', async () => {
    const u = await newUser(h);
    const changed = { ...DEFAULTS, daily: false, dailyTime: '08:15', coinsInvites: false };
    const put = await u.as('PUT', '/notification-prefs', changed);
    expectContract(put, setNotificationPrefs, 200);
    expect(put.body).toEqual(changed);

    const again = await u.as('PUT', '/notification-prefs', { ...changed, dailyTime: '21:45' });
    expect(again.body).toEqual({ ...changed, dailyTime: '21:45' });
    const res = await u.as('GET', '/notification-prefs');
    expectContract(res, getNotificationPrefs, 200);
    expect(res.body).toEqual({ ...changed, dailyTime: '21:45' });
  });

  it('refuses a time outside 08:00–21:45 or off the 15-minute steps', async () => {
    const u = await newUser(h);
    for (const dailyTime of ['22:00', '07:45', '21:10', '9:00']) {
      const res = await u.as('PUT', '/notification-prefs', { ...DEFAULTS, dailyTime });
      expect(res.status, dailyTime).toBe(400);
    }
    expect((await u.as('GET', '/notification-prefs')).body).toEqual(DEFAULTS);
  });

  it("never reads or changes another user's switches (IDOR)", async () => {
    const a = await newUser(h);
    const b = await newUser(h);
    await a.as('PUT', '/notification-prefs', { ...DEFAULTS, bills: false });
    expect((await b.as('GET', '/notification-prefs')).body).toEqual(DEFAULTS);
    await b.as('PUT', '/notification-prefs', { ...DEFAULTS, checkin: false });
    expect((await a.as('GET', '/notification-prefs')).body).toEqual({ ...DEFAULTS, bills: false });
  });
});
