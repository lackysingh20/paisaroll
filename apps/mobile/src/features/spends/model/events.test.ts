import type { LocalEntry } from '@/core/outbox';

import {
  ageDaysBand,
  entryAddedProps,
  entryDeletedProps,
  entryEditedProps,
  outdatedReason,
} from './events';

const lunch: LocalEntry = {
  id: 'e1',
  type: 'expense',
  amountPaise: 125_000,
  category: 'food',
  incomeKind: null,
  note: 'lunch',
  entryDate: '2026-12-10',
  source: 'manual',
  occurredAt: 0,
  syncState: 'pending',
  rejectCode: null,
};

describe('entry_added (events.md §4.4)', () => {
  it('bands the amount and never sends it (AC2)', () => {
    const props = entryAddedProps(lunch, { today: '2026-12-10', offline: false });
    expect(props).toEqual({
      type: 'spend',
      category: 'food',
      source: 'manual',
      amount_band: '1k_4k',
      offline: false,
      backdated: false,
    });
    expect(Object.values(props)).not.toContain(125_000);
    expect(Object.values(props)).not.toContain(1_250);
  });

  it('sends only the sources events.md lists: a system entry sends none (E28)', () => {
    const props = entryAddedProps(
      { ...lunch, source: 'system' },
      { today: '2026-12-10', offline: false },
    );
    expect(props.source).toBeNull();
  });

  it('marks an earlier date as backdated and keeps the offline flag', () => {
    expect(
      entryAddedProps(
        { ...lunch, type: 'income', category: null, source: 'text', entryDate: '2026-12-09' },
        { today: '2026-12-10', offline: true },
      ),
    ).toMatchObject({
      type: 'income',
      category: null,
      source: 'text',
      offline: true,
      backdated: true,
    });
  });
});

describe('entry_edited', () => {
  it('lists the changed fields and whether the category changed', () => {
    expect(entryEditedProps(lunch, { amountPaise: 130_000, category: 'eating_out' })).toEqual({
      fields: ['amount', 'category'],
      category_changed: true,
    });
    expect(
      entryEditedProps(lunch, {
        amountPaise: 125_000,
        note: 'dinner',
        entryDate: '2026-12-09',
        category: 'food',
      }),
    ).toEqual({ fields: ['note', 'date'], category_changed: false });
  });
});

describe('entry_deleted', () => {
  it('sends the type and a band for how old the entry is (PROPOSED bands)', () => {
    expect(entryDeletedProps(lunch, '2026-12-10')).toEqual({ type: 'spend', age_days: '0' });
    expect(ageDaysBand('2026-12-09', '2026-12-10')).toBe('1_6');
    expect(ageDaysBand('2026-12-03', '2026-12-10')).toBe('7_29');
    expect(ageDaysBand('2026-11-10', '2026-12-10')).toBe('30_plus');
  });
});

describe('balance_outdated_shown', () => {
  it('maps the summary reason to the catalogue reason', () => {
    expect(outdatedReason('salary_not_credited')).toBe('salary_day');
    expect(outdatedReason('stale')).toBe('eight_days');
  });
});
