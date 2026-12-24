import { localDate } from '@paisaroll/engine';

import { MAX_ITEMS_PER_MESSAGE, parseMessage } from './parse';

const today = localDate('2026-12-10');

describe('parseMessage (PRD §6.9)', () => {
  it('reads "Lunch 250, auto 80" as two spends (AC3)', () => {
    const r = parseMessage('Lunch 250, auto 80', { today, salaryDay: 1 });
    expect(r.items.map((i) => [i.amountPaise, i.category, i.entryDate])).toEqual([
      [25_000, 'food', '2026-12-10'],
      [8_000, 'travel', '2026-12-10'],
    ]);
    expect(r.unparsed).toEqual([]);
    expect(r.overLimit).toBe(false);
  });

  it('sets the date from "kal" and marks dates outside the window', () => {
    const r = parseMessage('kal 240 ka lunch', { today, salaryDay: 1 });
    expect(r.items[0]).toMatchObject({ entryDate: '2026-12-09', dateOk: true, label: 'lunch' });
    const early = parseMessage('parso chai 20', { today: localDate('2026-12-01'), salaryDay: 1 });
    // 29 Nov is in the cycle that just closed: allowed until 7 Dec (CL 63).
    expect(early.items[0]).toMatchObject({ entryDate: '2026-11-29', dateOk: true });
  });

  it('keeps parts with no amount for the user to fix', () => {
    const r = parseMessage('lunch, auto 80', { today, salaryDay: 1 });
    expect(r.unparsed).toEqual(['lunch']);
    expect(r.items).toHaveLength(1);
  });

  it('marks a part with no matching word as Other, to check', () => {
    expect(parseMessage('xyz 50', { today, salaryDay: 1 }).items[0]).toMatchObject({
      category: 'other',
      checkCategory: true,
    });
  });

  it(`keeps at most ${MAX_ITEMS_PER_MESSAGE} items (PROPOSED limit) and says so`, () => {
    const text = Array.from({ length: 12 }, (_, i) => `chai ${i + 10}`).join(', ');
    const r = parseMessage(text, { today, salaryDay: 1 });
    expect(r.items).toHaveLength(MAX_ITEMS_PER_MESSAGE);
    expect(r.overLimit).toBe(true);
  });

  it('a part with no amount keeps its words, category and date, and never an amount', () => {
    const r = parseMessage('auto 80, kal lunch, chai 0', { today, salaryDay: 1 });
    expect(r.unparsed).toEqual(['kal lunch', 'chai 0']);
    expect(r.missing).toMatchObject([
      {
        part: 'kal lunch',
        label: 'lunch',
        category: 'food',
        entryDate: '2026-12-09',
        dateOk: true,
      },
      // The day carries on to the next part, as it does for parts with an amount.
      { part: 'chai 0', label: 'chai', entryDate: '2026-12-09', dateOk: true },
    ]);
    expect(r.missing.every((m) => !('amountPaise' in m))).toBe(true);
  });

  it('an amount in lakh is left for the user, with its words and no amount', () => {
    const r = parseMessage('5 sau doodh, 2 lakh car', { today, salaryDay: 1 });
    expect(r.items).toMatchObject([{ label: 'doodh', amountPaise: 50_000 }]);
    expect(r.unparsed).toEqual(['2 lakh car']);
    expect(r.missing).toMatchObject([{ part: '2 lakh car', label: 'lakh car' }]);
  });

  it('the limit counts parts with no amount too', () => {
    const text = [...Array.from({ length: 9 }, () => 'chai 10'), 'lunch', 'dinner'].join(', ');
    const r = parseMessage(text, { today, salaryDay: 1 });
    expect([r.items.length, r.missing.length, r.overLimit]).toEqual([9, 1, true]);
  });
});
