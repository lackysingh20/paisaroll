import { caughtUpText } from './caught-up';

// notifications.md I10: "All caught up. {n} spends synced." (no amounts).
describe('caughtUpText', () => {
  it('says how many spends synced, in plain words', () => {
    expect(caughtUpText(1)).toBe('All caught up. 1 spend synced.');
    expect(caughtUpText(3)).toBe('All caught up. 3 spends synced.');
  });
});
