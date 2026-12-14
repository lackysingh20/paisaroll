import {
  bucketOf,
  CATEGORY_IDS,
  currentBalance,
  entryDateStatus,
  LATE_ENTRY_DAYS,
  type BalanceInput,
  type EntryDateStatus,
  type LocalDate,
  type Paise,
} from '@paisaroll/engine';
import { describe, expect, it } from 'vitest';

/**
 * Engine behaviour the api relies on, from WS1's follow-ups (owner rulings 2026-12-10 on WS6 Q1 and
 * Q2). These were `it.fails` until WS1 shipped them; the api's stand-ins were deleted with them.
 */

const d = (s: string) => s as LocalDate;
const rs = (rupees: number) => (rupees * 100) as Paise;
const spend = (on: string) =>
  ({ kind: 'expense', amount: rs(100), on: d(on), loggedOn: d(on), loggedAt: 1 }) as const;

/** engine-spec §17 T-10 to T-15 (§11.7). */
const ENTRY_DATE_VECTORS: [
  id: string,
  entry: string,
  received: string,
  day: number,
  want: EntryDateStatus,
][] = [
  ['T-10', '2026-11-30', '2026-12-07', 1, 'late_closed'],
  ['T-11', '2026-11-30', '2026-12-08', 1, 'cycle_closed'],
  ['T-12', '2026-10-31', '2026-12-02', 1, 'cycle_closed'],
  ['T-13', '2026-12-08', '2026-12-07', 1, 'entry_date_in_future'],
  ['T-14', '2026-12-05', '2026-12-07', 1, 'current'],
  ['T-15a', '2026-02-27', '2026-03-06', 31, 'late_closed'],
  ['T-15b', '2026-02-27', '2026-03-07', 31, 'cycle_closed'],
];

describe('WS1 follow-ups the api uses', () => {
  it('bucketOf("eating_out") is lifestyle [WS1 follow-up: CL 61]', () => {
    expect(CATEGORY_IDS).toContain('eating_out');
    expect(bucketOf('eating_out')).toBe('lifestyle');
  });

  it.each(ENTRY_DATE_VECTORS)(
    '%s: entryDateStatus(%s, %s, %i) is %s [WS1 follow-up: CL 63]',
    (_, e, r, day, want) => {
      expect(LATE_ENTRY_DAYS).toBe(7);
      expect(entryDateStatus(d(e), d(r), day as 1)).toBe(want);
    },
  );

  it('T-5a: a "No spend today" day in the look-back makes the salary credit due [WS1 follow-up: CL 33, D-24]', () => {
    const input: BalanceInput = {
      balance: { amount: rs(20_000), setOn: d('2026-11-20'), setAt: 0 },
      salary: rs(50_000),
      salaryDay: 1,
      today: d('2026-12-01'),
      entries: [spend('2026-11-25')],
      noSpendLoggedOn: [d('2026-11-28')],
    };
    expect(currentBalance(input)).toMatchObject({ credited: ['2026-12-01'], skipped: [] });
    // T-5 without the tap: skipped.
    expect(currentBalance({ ...input, noSpendLoggedOn: [] })).toMatchObject({
      credited: [],
      skipped: ['2026-12-01'],
    });
  });

  it('a salary change applies from the next salary day [WS1 follow-up: engine-spec §11.3 rule 3]', () => {
    const input: BalanceInput = {
      balance: { amount: rs(10_000), setOn: d('2026-11-15'), setAt: 0 },
      salary: rs(50_000),
      salaryChanges: [{ on: d('2026-12-10'), amount: rs(60_000) }],
      salaryDay: 1,
      today: d('2027-01-02'),
      entries: [spend('2026-11-28'), spend('2026-12-28')],
    };
    // 1 Dec credits the old ₹50,000; 1 Jan the new ₹60,000.
    expect(currentBalance(input).balance).toBe(rs(10_000 - 200 + 50_000 + 60_000));
  });
});
