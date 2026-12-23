import { describe, expect, it } from 'vitest';
import {
  decide,
  deferralsOf,
  deferredKey,
  hasRupeeAmount,
  inQuietHours,
  quietHoursEnd,
  shortDate,
  variantFor,
  type Candidate,
  type Recipient,
} from '../../src/modules/notifications/rules';

/** An IST wall-clock time on a date, as a UTC instant. */
const ist = (date: string, time: string) => new Date(`${date}T${time}:00.000+05:30`);

const ALL_ON = {
  bills: true,
  salaryDay: true,
  daily: true,
  checkin: true,
  goalsLevels: true,
  coinsInvites: true,
};

function recipient(over: Partial<Recipient> = {}): Recipient {
  return {
    status: 'active',
    remindersConsent: true,
    switches: ALL_ON,
    hasPushDevice: true,
    classNSentToday: 0,
    salaryDayPushLaterToday: false,
    ...over,
  };
}

let seq = 0;
function due(kind: Candidate['kind'], at: Date, deferrals = 0): Candidate {
  seq += 1;
  return { id: `n${seq}`, kind, scheduledFor: at, deferrals };
}

const NOON = ist('2026-12-15', '12:00');
const outcome = (now: Date, r: Recipient, cs: Candidate[]) =>
  Object.fromEntries(decide(now, r, cs).map(({ id, ...rest }) => [id, rest]));

describe('quiet hours, 10 pm to 8 am IST (notifications G3)', () => {
  it('starts at 22:00 and ends at 08:00', () => {
    expect(inQuietHours(ist('2026-12-15', '21:59'))).toBe(false);
    expect(inQuietHours(ist('2026-12-15', '22:00'))).toBe(true);
    expect(inQuietHours(ist('2026-12-16', '00:00'))).toBe(true);
    expect(inQuietHours(ist('2026-12-16', '07:59'))).toBe(true);
    expect(inQuietHours(ist('2026-12-16', '08:00'))).toBe(false);
  });

  it('ends at the next 8 am, before or after midnight', () => {
    expect(quietHoursEnd(ist('2026-12-15', '23:00'))).toEqual(ist('2026-12-16', '08:00'));
    expect(quietHoursEnd(ist('2026-12-16', '03:00'))).toEqual(ist('2026-12-16', '08:00'));
  });
});

describe('who gets a message at all', () => {
  it('sends a due class-N push to an active user with the consent, the switch and a device', () => {
    const c = due('N18', NOON);
    expect(outcome(NOON, recipient(), [c])).toEqual({ [c.id]: { action: 'send' } });
  });

  it('needs the reminders consent for class N only (G13)', () => {
    const n = due('N18', NOON);
    const t = due('N07', NOON);
    expect(outcome(NOON, recipient({ remindersConsent: false }), [n, t])).toEqual({
      [n.id]: { action: 'skip', reason: 'no_consent' },
      [t.id]: { action: 'send' },
    });
  });

  it("follows the user's switches; N05 is always on (§1.3)", () => {
    const n = due('N18', NOON);
    const bill = due('N07', NOON);
    const sms = due('N05', NOON);
    const switches = { ...ALL_ON, coinsInvites: false, bills: false };
    expect(outcome(NOON, recipient({ switches }), [n, bill, sms])).toEqual({
      [n.id]: { action: 'skip', reason: 'switched_off' },
      [bill.id]: { action: 'skip', reason: 'switched_off' },
      [sms.id]: { action: 'send' },
    });
  });

  it('pushes only to an active device with a token; SMS needs none (§4.4)', () => {
    const n = due('N18', NOON);
    const sms = due('N05', NOON);
    expect(outcome(NOON, recipient({ hasPushDevice: false }), [n, sms])).toEqual({
      [n.id]: { action: 'skip', reason: 'no_device' },
      [sms.id]: { action: 'send' },
    });
  });

  it('skips everything but N05 while deletion waits, and everything once erased', () => {
    const n = due('N18', NOON);
    const t = due('N07', NOON);
    const sms = due('N05', NOON);
    expect(outcome(NOON, recipient({ status: 'deletion_scheduled' }), [n, t, sms])).toEqual({
      [n.id]: { action: 'skip', reason: 'deletion_scheduled' },
      [t.id]: { action: 'skip', reason: 'deletion_scheduled' },
      [sms.id]: { action: 'send' },
    });
    expect(outcome(NOON, recipient({ status: 'deleted' }), [sms])).toEqual({
      [sms.id]: { action: 'skip', reason: 'account_deleted' },
    });
  });
});

describe('quiet hours in the dispatcher (G3)', () => {
  it('holds pushes and SMS until 8 am', () => {
    const night = ist('2026-12-15', '23:00');
    const n = due('N18', night);
    const sms = due('N05', night);
    const morning = ist('2026-12-16', '08:00');
    expect(outcome(night, recipient(), [n, sms])).toEqual({
      [n.id]: { action: 'wait', until: morning },
      [sms.id]: { action: 'wait', until: morning },
    });
  });

  it('skips a switched-off message at once instead of holding it', () => {
    const night = ist('2026-12-15', '23:00');
    const n = due('N18', night);
    const switches = { ...ALL_ON, coinsInvites: false };
    expect(outcome(night, recipient({ switches }), [n])).toEqual({
      [n.id]: { action: 'skip', reason: 'switched_off' },
    });
  });
});

describe('at most 2 class-N pushes an IST day, by priority (G4, §1.2)', () => {
  const nextMorning = ist('2026-12-16', '08:00');

  it('drops or defers a third class-N push, per its rule', () => {
    const r = recipient({ classNSentToday: 2 });
    const friend = due('N18', NOON); // rank 7: drop
    const reward = due('N19', NOON); // rank 6: defer up to 2 days
    const checkin = due('N14', NOON); // rank 2: defer to next day 7 pm, once
    expect(outcome(NOON, r, [friend, reward, checkin])).toEqual({
      [friend.id]: { action: 'skip', reason: 'daily_cap' },
      [reward.id]: { action: 'defer', until: nextMorning },
      [checkin.id]: { action: 'defer', until: ist('2026-12-16', '19:00') },
    });
  });

  // Conflict-log 107 G7: a deferred N16 (money type ready) is sent at the next 7 pm, its own slot.
  it('defers a capped N16 to the next day at 7 pm', () => {
    const r = recipient({ classNSentToday: 2 });
    const moneyType = due('N16', NOON);
    expect(outcome(NOON, r, [moneyType])).toEqual({
      [moneyType.id]: { action: 'defer', until: ist('2026-12-16', '19:00') },
    });
  });

  it('stops deferring once a message has used its days', () => {
    const r = recipient({ classNSentToday: 2 });
    const reward = due('N19', NOON, 2);
    const checkin = due('N14', NOON, 1);
    const expiry = due('N17', NOON, 2);
    expect(outcome(NOON, r, [reward, checkin, expiry])).toEqual({
      [reward.id]: { action: 'skip', reason: 'daily_cap' },
      [checkin.id]: { action: 'skip', reason: 'daily_cap' },
      [expiry.id]: { action: 'defer', until: nextMorning },
    });
  });

  it('fills the free slots highest rank first', () => {
    const friend = due('N18', NOON); // 7
    const reward = due('N19', NOON); // 6
    const moneyType = due('N16', NOON); // 5
    expect(outcome(NOON, recipient(), [friend, reward, moneyType])).toEqual({
      [moneyType.id]: { action: 'send' },
      [reward.id]: { action: 'send' },
      [friend.id]: { action: 'skip', reason: 'daily_cap' },
    });
    const friend2 = due('N18', NOON);
    const reward2 = due('N19', NOON);
    expect(outcome(NOON, recipient({ classNSentToday: 1 }), [friend2, reward2])).toEqual({
      [reward2.id]: { action: 'send' },
      [friend2.id]: { action: 'skip', reason: 'daily_cap' },
    });
  });

  it('never counts class T, and class T never takes a slot', () => {
    const r = recipient({ classNSentToday: 2 });
    const bill = due('N07', NOON);
    expect(outcome(NOON, r, [bill])).toEqual({ [bill.id]: { action: 'send' } });

    const cs = [due('N07', NOON), due('N08', NOON), due('N18', NOON), due('N19', NOON)];
    expect(decide(NOON, recipient(), cs).map((d) => d.action)).toEqual([
      'send',
      'send',
      'send',
      'send',
    ]);
  });

  it('keeps a slot for a salary-day push still to come today (N09/N10 never lose)', () => {
    const eight = ist('2026-12-15', '08:00');
    const reward = due('N19', eight);
    const friend = due('N18', eight);
    expect(outcome(eight, recipient({ salaryDayPushLaterToday: true }), [reward, friend])).toEqual({
      [reward.id]: { action: 'send' },
      [friend.id]: { action: 'skip', reason: 'daily_cap' },
    });
    const salary = due('N09', eight);
    const friend2 = due('N18', eight);
    const reward2 = due('N19', eight);
    expect(
      outcome(eight, recipient({ salaryDayPushLaterToday: true }), [friend2, salary, reward2]),
    ).toEqual({
      [salary.id]: { action: 'send' },
      [reward2.id]: { action: 'send' },
      [friend2.id]: { action: 'skip', reason: 'daily_cap' },
    });
  });

  it('never sends a third class-N push, even a salary-day one (G4 is the master plan rule)', () => {
    const salary = due('N10', NOON);
    expect(outcome(NOON, recipient({ classNSentToday: 2 }), [salary])).toEqual({
      [salary.id]: { action: 'skip', reason: 'daily_cap' },
    });
  });
});

describe('deferral keys (§1.2 "defer up to n days")', () => {
  it('counts the deferrals in the dedupe key, keeping the original key', () => {
    expect(deferralsOf('N19:ref-1')).toBe(0);
    expect(deferredKey('N19:ref-1', 1)).toBe('N19:ref-1#d1');
    expect(deferralsOf('N19:ref-1#d1')).toBe(1);
    expect(deferredKey('N19:ref-1#d1', 2)).toBe('N19:ref-1#d2');
    expect(deferralsOf('N19:ref-1#d2')).toBe(2);
  });
});

describe('copy variants rotate (G6)', () => {
  it('never repeats a variant twice in a row and picks the least recently used', () => {
    const picks = [0, 1, 2, 3, 4, 5].map((sent) => variantFor(sent, 3));
    expect(picks).toEqual([0, 1, 2, 0, 1, 2]);
    expect([0, 1, 2].map((sent) => variantFor(sent, 1))).toEqual([0, 0, 0]);
  });
});

describe('no rupee amounts in push or SMS text (G1; G2 PROPOSED)', () => {
  it('finds an amount written any common way', () => {
    for (const text of ['₹500 left', 'Pay ₹ 1,000', 'Rs. 200 due', 'INR 50', 'only 500 rupees']) {
      expect(hasRupeeAmount(text), text).toBe(true);
    }
  });

  it('allows coin counts, streak days and the feature name', () => {
    for (const text of [
      '+100 coins: a friend you invited finished setting up.',
      'Keep your 7-day streak going.',
      "See today's ₹ a day.",
    ]) {
      expect(hasRupeeAmount(text), text).toBe(false);
    }
  });
});

describe('dates in messages (copy-style §8)', () => {
  it('writes day and month, and the year only when it is not this year', () => {
    expect(shortDate('2027-01-05', '2026-12-06')).toBe('5 Jan 2027');
    expect(shortDate('2026-12-25', '2026-12-06')).toBe('25 Dec');
  });
});
