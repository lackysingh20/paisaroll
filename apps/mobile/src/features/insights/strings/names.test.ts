import { insightsEn } from './en';

// copy-style.md §9.1 rule 1 (sentence case). Owner decision E7 (conflict-log 107): "Home & bills".
it('bucket names are in sentence case', () => {
  expect(insightsEn.buckets.home_bills).toBe('Home & bills');
});
