/**
 * Conflict-log 107 G1: the premium field shows only once some insurance cover is Yes, as
 * paisaroll.com does (engine-spec §4.1 rule 2: a premium counts only then).
 */
import { ThemeProvider } from '@paisaroll/ui';
import { render, screen } from '@testing-library/react-native';

import type { QuizDraftAnswers } from './model/answers';
import { Step3 } from './steps';

async function premiumShown(answers: QuizDraftAnswers) {
  const view = await render(
    <ThemeProvider scheme="light">
      <Step3 answers={answers} setAnswer={jest.fn()} />
    </ThemeProvider>,
  );
  const shown = screen.queryAllByTestId('quiz-premium').length > 0;
  await view.unmount();
  return shown;
}

describe('P-Quiz step 3: the premium field', () => {
  it('is hidden until a cover is Yes', async () => {
    expect(await premiumShown({})).toBe(false);
    expect(await premiumShown({ selfHealth: 'no', familyHealth: 'unknown', term: 'na' })).toBe(
      false,
    );
  });

  it('shows once any cover is Yes', async () => {
    for (const yes of [{ selfHealth: 'yes' }, { familyHealth: 'yes' }, { term: 'yes' }] as const)
      expect(await premiumShown({ selfHealth: 'no', familyHealth: 'no', term: 'no', ...yes })).toBe(
        true,
      );
  });
});
