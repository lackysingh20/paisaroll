import { rewardsEn } from './en';

// copy-style.md §4 glossary: "Your month | Not: Wrap". Owner decision E6 (conflict-log 107):
// "Wrap themes" becomes "Themes for your month", the P-Themes title (screens.md).
it('the Use coins row names the themes "Themes for your month"', () => {
  expect(rewardsEn.use.themes).toBe('Themes for your month');
});
