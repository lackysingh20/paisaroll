/**
 * Lane R conformance: push text rules (notifications.md G1, G2, §5 criterion 6; conflict log 80).
 * Maps to docs/qa/conformance/notifications.md.
 */
import { describe, expect, it } from 'vitest';
import { PUSH_COPY } from '../../src/modules/notifications/catalogue';
import { hasRupeeAmount } from '../../src/modules/notifications/rules';

describe('CL 80: the G2 check refuses any digits after ₹', () => {
  it.each([
    'Loan ₹  5000 is due today.',
    'Loan ₹\u00a0\u00a05000 is due today.',
    'Loan ₹\t5000 is due today.',
    'Loan INR  5000 is due today.',
    'Loan Rs.  5000 is due today.',
  ])('refuses %j', (text) => {
    expect(hasRupeeAmount(text)).toBe(true);
  });

  it('still allows the feature name "₹ a day" and coin counts', () => {
    expect(hasRupeeAmount("See today's ₹ a day.")).toBe(false);
    expect(hasRupeeAmount('+100 coins for your 7-day streak.')).toBe(false);
  });
});

describe('§5 criterion 6: no push in the catalogue carries a rupee amount', () => {
  const texts = Object.entries(PUSH_COPY).flatMap(([kind, copy]) => {
    const sets = [copy!, ...Object.values(copy!.alternates ?? {})];
    return sets.flatMap((c) =>
      [...c.variants, ...(c.title === undefined ? [] : [c.title])].map((t) => [kind, t] as const),
    );
  });

  it('reads every variant, title and alternate', () => {
    expect(texts.length).toBeGreaterThan(20);
  });

  it.each(texts)('%s: %j has no rupee amount, balance or salary placeholder', (_kind, text) => {
    expect(hasRupeeAmount(text)).toBe(false);
    expect(text).not.toMatch(/\{(amount|balance|salary|perDay|left)\}/i);
  });
});
