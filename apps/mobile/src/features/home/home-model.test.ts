import { ApiError, type ApiClient } from '@/core/api';
import { PARITY } from '@/features/quiz/model/fixtures';
import { clearDraft, loadDraft, saveDraft } from '@/features/quiz/model/draft-store';

import { insightText, type Insight } from './model/insight';
import { isOffline, keepSavedPlan, savePendingPlan } from './model/save-plan';
import { firstName, greetingPart, ordinal, salaryEdit, setupErrors } from './model/setup';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

/** A fake client: GET /profile/financial answers `profile`; PUT records its body. */
function fakeApi(profile: { version: number } | 'none') {
  const puts: unknown[] = [];
  const api = {
    GET: jest.fn(async () => {
      const response =
        profile === 'none'
          ? json(404, {
              error: { code: 'quiz_not_taken', message: 'Find your money level first.' },
            })
          : json(200, profile);
      const body = await response.clone().json();
      return response.ok ? { data: body, response } : { error: body, response };
    }),
    PUT: jest.fn(async (_path: string, init: { body: unknown }) => {
      puts.push(init.body);
      const response = json(200, {});
      return { data: {}, response };
    }),
  };
  return { api: api as unknown as ApiClient, puts };
}

beforeEach(async () => {
  await clearDraft();
});

describe('saving the quiz plan after sign-in (J1 step 15)', () => {
  it('does nothing without a finished quiz on the phone', async () => {
    const { api, puts } = fakeApi('none');
    expect(await savePendingPlan(api)).toEqual({ kind: 'none' });
    await saveDraft({ answers: PARITY, step: 5, finished: false });
    expect(await savePendingPlan(api)).toEqual({ kind: 'none' });
    expect(puts).toHaveLength(0);
  });

  it('a new account: saves the answers as the first version and clears the draft', async () => {
    const { api, puts } = fakeApi('none');
    await saveDraft({ answers: PARITY, step: 5, finished: true });
    expect(await savePendingPlan(api)).toEqual({ kind: 'saved' });
    expect(puts).toEqual([
      expect.objectContaining({
        source: 'quiz',
        baseVersion: null,
        answers: expect.objectContaining({ salary: { status: 'known', value: 5_000_000 } }),
      }),
    ]);
    expect(await loadDraft()).toBeNull();
  });

  it('a returning number: asks first, then replaces the saved version, or keeps it', async () => {
    const { api, puts } = fakeApi({ version: 3 });
    await saveDraft({ answers: PARITY, step: 5, finished: true });
    expect(await savePendingPlan(api)).toEqual({ kind: 'confirm', baseVersion: 3 });
    expect(puts).toHaveLength(0);
    expect(await loadDraft()).not.toBeNull();

    expect(await savePendingPlan(api, { baseVersion: 3 })).toEqual({ kind: 'saved' });
    expect(puts).toEqual([expect.objectContaining({ baseVersion: 3 })]);

    await saveDraft({ answers: PARITY, step: 5, finished: true });
    await keepSavedPlan();
    expect(await loadDraft()).toBeNull();
  });

  it('keeps the draft when the server can’t be reached', async () => {
    const { api } = fakeApi('none');
    (api.PUT as jest.Mock).mockRejectedValueOnce(new ApiError(0, 'network', ''));
    await saveDraft({ answers: PARITY, step: 5, finished: true });
    await expect(savePendingPlan(api)).rejects.toThrow();
    expect(await loadDraft()).not.toBeNull();
  });

  it('tells offline apart from a server answer', () => {
    expect(isOffline(new ApiError(0, 'network', ''))).toBe(true);
    expect(isOffline(new ApiError(500, 'http_500', ''))).toBe(false);
  });
});

describe('P-Setup rules (PRD §6.3)', () => {
  it('asks salary only when unknown, ₹1,000–₹10,00,000; balance ₹0–₹50,00,000', () => {
    expect(setupErrors({ askSalary: false, salary: null, balance: 0 })).toEqual({
      salary: null,
      balance: null,
    });
    expect(setupErrors({ askSalary: true, salary: null, balance: null })).toEqual({
      salary: 'salaryRequired',
      balance: 'balanceRequired',
    });
    expect(setupErrors({ askSalary: true, salary: 99_999, balance: 500_000_001 })).toEqual({
      salary: 'salaryRange',
      balance: 'balanceTooLarge',
    });
    expect(setupErrors({ askSalary: true, salary: 100_000_000, balance: 500_000_000 })).toEqual({
      salary: null,
      balance: null,
    });
  });

  it('says the salary date as an ordinal', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 30].map(ordinal)).toEqual([
      '1st',
      '2nd',
      '3rd',
      '4th',
      '11th',
      '12th',
      '13th',
      '21st',
      '22nd',
      '23rd',
      '30th',
    ]);
  });

  it('greets by the IST hour with the first name (PRD §5.7 rule 6)', () => {
    expect([4, 5, 11, 12, 16, 17, 23].map(greetingPart)).toEqual([
      'evening',
      'morning',
      'morning',
      'afternoon',
      'afternoon',
      'evening',
      'evening',
    ]);
    expect(firstName('  Asha  Rao ')).toBe('Asha');
    expect(firstName(null)).toBeNull();
    expect(firstName('   ')).toBeNull();
  });
});

describe('today’s insight as words (PRD §8.11)', () => {
  const words = {
    t: (key: string, v?: Record<string, unknown>) => `${key} ${JSON.stringify(v ?? {})}`,
    category: (id: string) => `<${id}>`,
    day: (iso: string) => `day(${iso})`,
    inr: (p: number) => `₹${p / 100}`,
  };
  const line = (key: Insight['key'], values: Insight['values']) =>
    insightText({ key, values, filter: null }, words);

  it('fills each line from its values', () => {
    expect(line('days_to_salary', { n: 26 })).toBe('insight.days_to_salary {"count":26}');
    expect(line('roll_left', { leftPaise: 250_000 })).toBe('insight.roll_left {"amount":"₹2500"}');
    expect(line('next_bill', { name: 'Rent', amountPaise: 1_500_000, date: '2026-12-20' })).toBe(
      'insight.next_bill {"name":"Rent","amount":"₹15000","date":"day(2026-12-20)"}',
    );
    expect(line('days_of_work', { category: 'food', tenths: 30 })).toBe(
      'insight.days_of_work {"category":"<food>","days":"3.0"}',
    );
    expect(line('vs_usual', { changeBps: -6_250 })).toBe('insight.vs_usual_less {"pct":63}');
    expect(line('vs_usual', { changeBps: 1_549 })).toBe('insight.vs_usual_more {"pct":15}');
    expect(line('category_jump', { category: 'shopping', changeBps: 2_000 })).toBe(
      'insight.category_jump {"category":"<shopping>","pct":20}',
    );
  });

  it('shows nothing for keys with no line yet, or missing values', () => {
    expect(line('subscriptions', {})).toBeNull();
    expect(line('goal_tip', {})).toBeNull();
    expect(line('days_to_salary', {})).toBeNull();
    expect(line('next_bill', { name: 'Rent' })).toBeNull();
    expect(line('vs_usual', { changeBps: 0 })).toBeNull();
  });
});

describe('salaryEdit (PRD §6.3 edit mode)', () => {
  it('a known salary can be changed but not cleared; an unknown one may stay empty', () => {
    expect(salaryEdit(5_000_000, 6_000_000)).toEqual({ error: null, changed: true });
    expect(salaryEdit(5_000_000, 5_000_000)).toEqual({ error: null, changed: false });
    expect(salaryEdit(5_000_000, null)).toEqual({ error: 'salaryRequired', changed: false });
    expect(salaryEdit(null, null)).toEqual({ error: null, changed: false });
    expect(salaryEdit(null, 99_999)).toEqual({ error: 'salaryRange', changed: false });
    expect(salaryEdit(null, 100_000_001)).toEqual({ error: 'salaryRange', changed: false });
    expect(salaryEdit(null, 100_000)).toEqual({ error: null, changed: true });
  });
});
