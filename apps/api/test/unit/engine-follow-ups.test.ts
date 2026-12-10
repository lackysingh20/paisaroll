import * as engine from '@paisaroll/engine';
import {
  bucketOf,
  CATEGORY_IDS,
  currentBalance,
  type BalanceInput,
  type CategoryId,
  type LocalDate,
  type Paise,
} from '@paisaroll/engine';
import { describe, expect, it } from 'vitest';
import {
  entryDateStatus,
  pendingDefaultBuckets,
  type EntryDateStatus,
} from '../../src/modules/entries/engine-pending';

/**
 * WS1 follow-ups the api waits for (owner ruling 2026-12-10, WS6 Q1). Each `it.fails` calls the
 * engine itself, so it turns red the moment WS1's version lands. Then make it a normal `it` and
 * delete the matching shim code (src/modules/entries/engine-pending.ts) in the same commit.
 */

const d = (s: string) => s as LocalDate;
const rs = (rupees: number) => (rupees * 100) as Paise;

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

describe('temporary shim (entries/engine-pending.ts)', () => {
  it.each(ENTRY_DATE_VECTORS)('%s: entryDateStatus(%s, %s, %i) is %s', (_, e, r, day, want) => {
    expect(entryDateStatus(d(e), d(r), day)).toBe(want);
  });

  it('defaults eating_out to lifestyle while the engine lacks it (CL 61)', () => {
    expect(pendingDefaultBuckets()).toEqual({ eating_out: 'lifestyle' });
  });
});

describe('WS1 follow-ups: these fail until the engine has them', () => {
  it.fails('bucketOf("eating_out") is lifestyle [WS1 follow-up: CL 61]', () => {
    expect(CATEGORY_IDS).toContain('eating_out');
    expect(bucketOf('eating_out' as CategoryId)).toBe('lifestyle');
  });

  it.fails('entryDateStatus matches T-10 to T-15 [WS1 follow-up: CL 63]', () => {
    const fromEngine = (engine as Record<string, unknown>)[
      'entryDateStatus'
    ] as typeof entryDateStatus;
    for (const [, e, r, day, want] of ENTRY_DATE_VECTORS) {
      expect(fromEngine(d(e), d(r), day)).toBe(want);
    }
  });

  // The engine's input for marker days isn't specified yet; `noSpendDays` is WS6's proposal to WS1.
  it.fails(
    'T-5a: a "No spend today" day in the look-back makes the salary credit due [WS1 follow-up: CL 33, D-24]',
    () => {
      const input = {
        balance: { amount: rs(20_000), setOn: d('2026-11-20'), setAt: 0 },
        salary: rs(50_000),
        salaryDay: 1,
        today: d('2026-12-01'),
        entries: [
          {
            kind: 'expense',
            amount: rs(100),
            on: d('2026-11-25'),
            loggedOn: d('2026-11-25'),
            loggedAt: 1,
          },
        ],
        noSpendDays: [d('2026-11-28')],
      } as BalanceInput;
      expect(currentBalance(input)).toMatchObject({ credited: ['2026-12-01'], skipped: [] });
    },
  );

  // Not specified yet either; `salaryChanges` (on that day, the salary became `amount`) is WS6's
  // proposal. A change applies from the next salary day after it (engine-spec §11.3 rule 3).
  it.fails(
    'a salary change applies from the next salary day [WS1 follow-up: engine-spec §11.3 rule 3]',
    () => {
      const spend = (on: string) =>
        ({ kind: 'expense', amount: rs(100), on: d(on), loggedOn: d(on), loggedAt: 1 }) as const;
      const input = {
        balance: { amount: rs(10_000), setOn: d('2026-11-15'), setAt: 0 },
        salary: rs(50_000),
        salaryChanges: [{ on: d('2026-12-10'), amount: rs(60_000) }],
        salaryDay: 1,
        today: d('2027-01-02'),
        entries: [spend('2026-11-28'), spend('2026-12-28')],
      } as BalanceInput;
      // 1 Dec credits the old ₹50,000; 1 Jan the new ₹60,000.
      expect(currentBalance(input).balance).toBe(rs(10_000 - 200 + 50_000 + 60_000));
    },
  );
});
