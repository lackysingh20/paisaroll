import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  CATALOGUE,
  defOf,
  type Kind,
  type ReminderSwitch,
} from '../../src/modules/notifications/catalogue';
import { decide, type Recipient } from '../../src/modules/notifications/rules';

/**
 * The dispatcher follows the tables in docs/product/notifications.md §1.1–§1.3, read from the
 * document itself (PRD §10.4, §14): class, priority, what a losing message does, and its switch.
 * Then the global rules, for every kind.
 */
const doc = readFileSync(
  new URL('../../../../docs/product/notifications.md', import.meta.url),
  'utf8',
);

/** The cells of the first table under a heading, without its header rows. */
function table(heading: string): string[][] {
  const from = doc.indexOf(`### ${heading}`);
  expect(from, heading).toBeGreaterThan(-1);
  const lines = doc.slice(from).split('\n');
  const first = lines.findIndex((l) => l.startsWith('|'));
  const rows: string[][] = [];
  for (const line of lines.slice(first)) {
    if (!line.startsWith('|')) break;
    rows.push(
      line
        .split('|')
        .slice(1, -1)
        .map((c) => c.trim()),
    );
  }
  return rows.slice(2);
}

const kinds = Object.keys(CATALOGUE) as Kind[];
const inCatalogue = (id: string): id is Kind => Object.hasOwn(CATALOGUE, id);
const idsIn = (text: string) => [...text.matchAll(/\bN\d{2}\b/g)].map((m) => m[0]);

describe('the catalogue is the document’s table', () => {
  it('ranks class N as §1.2 does; everything else is class T', () => {
    const ranks = Object.fromEntries(
      table('1.2').flatMap(([rank, ids]) => idsIn(ids!).map((id) => [id, Number(rank)])),
    );
    const ours = kinds.filter((k) => defOf(k).class === 'N');
    expect(Object.fromEntries(ours.map((k) => [k, defOf(k).rank]))).toEqual(ranks);
  });

  it('drops or defers a losing message as §1.2 does', () => {
    for (const [, ids, loses] of table('1.2')) {
      for (const id of idsIn(ids!).filter(inCatalogue)) {
        const ours = defOf(id).onLose;
        const days = /up to (\d) days/.exec(loses!)?.[1] ?? (/\bonce\b/.test(loses!) ? '1' : null);
        if (!loses!.startsWith('defer')) expect(ours, id).toEqual({ kind: 'drop' });
        else {
          const to = loses!.includes('7 pm') ? 'evening' : 'morning';
          expect(ours, id).toEqual({ kind: 'defer', times: Number(days), to });
        }
      }
    }
  });

  it('puts each kind under the switch §1.3 names, or none', () => {
    const NAMES: Record<string, ReminderSwitch> = {
      bills: 'bills',
      salary_day: 'salaryDay',
      daily: 'daily',
      checkin: 'checkin',
      goals_levels: 'goalsLevels',
      coins_invites: 'coinsInvites',
    };
    const switches = new Map<string, ReminderSwitch>();
    for (const [, ids, value] of table('1.3')) {
      const name = NAMES[value!.replaceAll('`', '')];
      if (name) for (const id of idsIn(ids!)) switches.set(id, name);
    }
    expect(switches.size).toBeGreaterThan(10);
    expect(Object.fromEntries(kinds.map((k) => [k, defOf(k).switch]))).toEqual(
      Object.fromEntries(kinds.map((k) => [k, switches.get(k) ?? null])),
    );
  });
});

const ist = (time: string) => new Date(`2026-12-15T${time}+05:30`);
const recipient: Recipient = {
  status: 'active',
  remindersConsent: true,
  switches: {
    bills: true,
    salaryDay: true,
    daily: true,
    checkin: true,
    goalsLevels: true,
    coinsInvites: true,
  },
  hasPushDevice: true,
  classNSentToday: 0,
  salaryDayPushLaterToday: false,
};
const decisionFor = (kind: Kind, now: Date, over: Partial<Recipient> = {}) => {
  const [d] = decide(now, { ...recipient, ...over }, [
    { id: 'x', kind, scheduledFor: now, deferrals: 0 },
  ]);
  return d!;
};

describe.each(kinds)('%s', (kind) => {
  it('waits for 8 am from 22:00 to 07:59:59, and goes out from 08:00 to 21:59:59 (G3)', () => {
    expect(decisionFor(kind, ist('21:59:59'))).toEqual({ id: 'x', action: 'send' });
    expect(decisionFor(kind, ist('22:00:00'))).toEqual({
      id: 'x',
      action: 'wait',
      until: new Date('2026-12-16T08:00:00+05:30'),
    });
    expect(decisionFor(kind, ist('07:59:59'))).toEqual({
      id: 'x',
      action: 'wait',
      until: ist('08:00:00'),
    });
    expect(decisionFor(kind, ist('08:00:00'))).toEqual({ id: 'x', action: 'send' });
  });

  it('needs the reminders consent exactly when it is class N (G13)', () => {
    expect(decisionFor(kind, ist('12:00:00'), { remindersConsent: false })).toEqual(
      defOf(kind).class === 'N'
        ? { id: 'x', action: 'skip', reason: 'no_consent' }
        : { id: 'x', action: 'send' },
    );
  });

  it('is held back by the day’s 2 exactly when it is class N (G4)', () => {
    const action = decisionFor(kind, ist('12:00:00'), { classNSentToday: 2 }).action;
    if (defOf(kind).class === 'N') expect(action).not.toBe('send');
    else expect(action).toBe('send');
  });
});
