import { completeCheckin, getCurrentCheckin, getStreak, pushEntries } from '@paisaroll/contracts';
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { generateCheckins } from '../../../src/modules/checkins';
import { closeAllStreaks } from '../../../src/modules/streaks';
import { expectContract, useHarness } from '../../support/harness';
import { ev, expense, newUser, push, rs, setUpTracker, takeQuiz, type User } from './helpers';

/**
 * Which day a save counts on, whatever the phone's time zone or clock says (offline-sync §9;
 * engine-spec §12.2 rule 2), and when a weekly check-in comes and goes (PRD §9.6 rule 1).
 */
const h = useHarness();
const DAY = 86_400_000;
const MINUTE = 60_000;

const ist = (date: string, time: string) => new Date(`${date}T${time}+05:30`);
/** Moves to an exact moment, signed in: `renew` moves the clock on a little, so it is set again. */
const at = async (when: Date, u: User) => {
  h.clock.set(when.toISOString());
  await u.renew();
  h.clock.set(when.toISOString());
};

async function trackedUser() {
  const u = await newUser(h);
  await takeQuiz(u);
  await setUpTracker(u);
  return u;
}

async function streakOf(u: User) {
  const res = await u.as('GET', '/streak');
  expectContract(res, getStreak, 200);
  return res.body as {
    current: number;
    days: { date: string; state: string }[];
  };
}
const loggedDays = async (u: User) =>
  (await streakOf(u)).days.filter((d) => d.state === 'logged').map((d) => d.date);

async function send(u: User, events: unknown[], clientTime?: Date) {
  const res = await push(h, u, events, clientTime ? { clientTime } : {});
  expectContract(res, pushEntries, 200);
  return (res.body.results as { status: string; code?: string }[]).map((r) => r.code ?? r.status);
}

/** An instant as a phone set to another zone writes it, e.g. `local(d, -8)` in Los Angeles. */
function local(when: Date, hours: number) {
  const wall = new Date(when.getTime() + hours * 60 * MINUTE).toISOString().slice(0, 23);
  const abs = Math.abs(hours);
  const hh = String(Math.floor(abs)).padStart(2, '0');
  const mm = String((abs % 1) * 60).padStart(2, '0');
  return `${wall}${hours < 0 ? '-' : '+'}${hh}:${mm}`;
}

describe('a phone in another time zone', () => {
  it.each([
    ['Los Angeles', -8],
    ['London', 0],
    ['Kolkata', 5.5],
    ['Kathmandu', 5.75],
    ['Tokyo', 9],
    ['Auckland', 13],
  ])('%s: the day turns at midnight in India, not on the phone', async (_place, zone) => {
    const u = await trackedUser();
    const before = ist('2026-12-10', '23:59:59.999');
    const after = ist('2026-12-11', '00:00:00.000');
    await at(ist('2026-12-11', '00:01:00'), u);
    const saved = (when: Date, date: string) => ({
      ...ev.create(h, expense(h, rs(50), { entryDate: date })),
      occurredAt: local(when, zone),
    });
    expect(await send(u, [saved(before, '2026-12-10')])).toEqual(['applied']);
    expect(await loggedDays(u)).toEqual(['2026-12-10']);
    expect(await send(u, [saved(after, '2026-12-11')])).toEqual(['applied']);
    expect(await loggedDays(u)).toEqual(['2026-12-10', '2026-12-11']);
  });

  it('flying out and back: one save each Indian day is a 7-day streak', async () => {
    const u = await trackedUser();
    for (const [i, zone] of [5.5, 9, 9, -8, -8, 0, 5.5].entries()) {
      await at(new Date(ist('2026-12-07', '12:00:00').getTime() + i * DAY), u);
      const event = { ...ev.create(h, expense(h, rs(50))), occurredAt: local(h.clock.now(), zone) };
      expect(await send(u, [event])).toEqual(['applied']);
    }
    expect((await streakOf(u)).current).toBe(7);
  });

  it('two saves on two phone dates but one Indian day count once', async () => {
    const u = await trackedUser();
    // 23:30 on the 9th and 00:30 on the 10th in Los Angeles are both the 10th in India.
    await at(ist('2026-12-10', '13:00:00'), u);
    const first = { ...ev.create(h, expense(h, rs(50))), occurredAt: local(h.clock.now(), -8) };
    expect(first.occurredAt).toContain('2026-12-09T23:30');
    await send(u, [first]);
    await at(ist('2026-12-10', '14:00:00'), u);
    const second = { ...ev.create(h, expense(h, rs(50))), occurredAt: local(h.clock.now(), -8) };
    expect(second.occurredAt).toContain('2026-12-10T00:30');
    await send(u, [second]);
    expect((await streakOf(u)).current).toBe(1);
  });

  it('"No spend today" takes India’s date and refuses the phone’s own', async () => {
    const u = await trackedUser();
    await at(ist('2026-12-10', '13:00:00'), u); // still the 9th in Los Angeles
    expect(await send(u, [ev.noSpend(h, '2026-12-09')])).toEqual(['not_today']);
    expect(await send(u, [ev.noSpend(h, '2026-12-10')])).toEqual(['applied']);
    expect((await streakOf(u)).current).toBe(1);
  });
});

describe('a phone whose clock is wrong', () => {
  // Saved at 23:55 on the 10th and sent at 00:03 on the 11th, by the server's clock.
  const saved = ist('2026-12-10', '23:55:00');
  const sent = ist('2026-12-11', '00:03:00');
  it.each([
    ['right', 0, '2026-12-10'],
    ['10 minutes fast', 10 * MINUTE, '2026-12-10'],
    ['10 minutes slow', -10 * MINUTE, '2026-12-10'],
    ['over 10 minutes fast', 10 * MINUTE + 1, '2026-12-11'],
    ['over 10 minutes slow', -10 * MINUTE - 1, '2026-12-11'],
    ['a day fast', DAY, '2026-12-11'],
    ['a year slow', -365 * DAY, '2026-12-11'],
  ])('%s: a save before midnight, sent after it', async (_name, off, day) => {
    const u = await trackedUser();
    await at(sent, u);
    const event = ev.create(
      h,
      expense(h, rs(50), { entryDate: '2026-12-10' }),
      randomUUID(),
      new Date(saved.getTime() + off),
    );
    expect(await send(u, [event], new Date(sent.getTime() + off))).toEqual(['applied']);
    expect(await loggedDays(u)).toEqual([day]);
  });
});

describe('"No spend today" tapped offline', () => {
  it.each([
    ['the next morning', ist('2026-12-11', '09:00:00'), 'applied'],
    ['48 hours later', ist('2026-12-12', '20:00:00'), 'applied'],
    ['a moment past 48 hours', new Date(ist('2026-12-12', '20:00:00').getTime() + 1), 'not_today'],
  ])('sent %s', async (_name, arrives, outcome) => {
    const u = await trackedUser();
    await at(arrives, u);
    const tap = ev.noSpend(h, '2026-12-10', ist('2026-12-10', '20:00:00'));
    expect(await send(u, [tap])).toEqual([outcome]);
    expect(await loggedDays(u)).toEqual(outcome === 'applied' ? ['2026-12-10'] : []);
  });
});

describe('the weekly check-in comes and goes (PRD §9.6 rule 1)', () => {
  async function current(u: User) {
    const res = await u.as('GET', '/checkins/current');
    expectContract(res, getCurrentCheckin, 200);
    return res.body.checkin as { id: string; weekEnding: string; first: boolean } | null;
  }
  /** Logs one spend a day at 10:00 from `from` for 7 days, and stays on the last day. */
  async function sevenDays(from: string, u: User) {
    for (let i = 0; i < 7; i += 1) {
      await at(new Date(ist(from, '10:00:00').getTime() + i * DAY), u);
      await send(u, [ev.create(h, expense(h, rs(50)))]);
    }
  }
  const sunday = async (date: string, u: User) => {
    await at(ist(date, '19:00:00'), u);
    await closeAllStreaks(h.deps);
    return generateCheckins(h.deps);
  };

  it('stays to the last moment before the next, then can no longer be finished', async () => {
    const u = await trackedUser();
    await sevenDays('2026-12-07', u); // Monday to Sunday the 13th
    const first = await current(u);
    expect(first).toMatchObject({ first: true, weekEnding: '2026-12-13' });

    await at(ist('2026-12-20', '18:58:00'), u);
    h.clock.set(ist('2026-12-20', '18:59:59.999').toISOString());
    expect((await current(u))!.id).toBe(first!.id);
    h.clock.set(ist('2026-12-20', '19:00:00').toISOString());
    expect(await current(u)).toBeNull(); // before the job has run
    const late = await u.as('POST', `/checkins/${first!.id}/complete`);
    expectContract(late, completeCheckin, 404);
  });

  it('keeps coming each Sunday after the streak breaks; a second run of 7 is no new first', async () => {
    const u = await trackedUser();
    await sevenDays('2026-12-07', u);
    await current(u);
    expect(await sunday('2026-12-20', u)).toMatchObject({ created: 1 });
    expect((await streakOf(u)).current).toBe(0);
    expect(await current(u)).toMatchObject({ first: false, weekEnding: '2026-12-20' });

    await sevenDays('2026-12-21', u);
    expect((await streakOf(u)).current).toBe(7);
    expect(await current(u)).toMatchObject({ first: false, weekEnding: '2026-12-20' });
    expect(await sunday('2026-12-27', u)).toMatchObject({ created: 1 });
    expect(await current(u)).toMatchObject({ first: false, weekEnding: '2026-12-27' });
  });
});
