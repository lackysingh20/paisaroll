/** P-Home's level card (direction-ac.md §3.2; PRD §6.2 row 7; components.md §20). */
import type { ObstacleKey } from '@paisaroll/engine';
import { ThemeProvider } from '@paisaroll/ui';
import { render, screen, userEvent } from '@testing-library/react-native';
import { router } from 'expo-router';
import { View } from 'react-native';

import { i18n } from '@/core/i18n';
import type { ApiAssessment } from '@/features/bridge/assessment';
import { apiAssessmentFor } from '@/features/bridge/testing/api-assessment';
import { allWords, FORBIDDEN } from '@/features/bridge/testing/words';
import { PARITY } from '@/features/quiz/model/fixtures';
import { REVEAL } from '@/features/reveal/strings';

import { bridgeCard } from './model/bridge';
import { LevelCard } from './ui/LevelCard';

const t = i18n.getFixedT('en', REVEAL);
const GRINDER = apiAssessmentFor(PARITY);
const withObstacle = (obstacle: ObstacleKey | null): ApiAssessment => ({
  ...GRINDER,
  bridge: { ...GRINDER.bridge, obstacle } as ApiAssessment['bridge'],
});
const KEYS: ObstacleKey[] = [
  'deficit',
  'essentials',
  'debt',
  'health',
  'term',
  'emergency',
  'investing',
  'lifestyle',
  'unplanned',
];

const onOpen = jest.fn();
const show = (a: ApiAssessment | null) =>
  render(
    <ThemeProvider scheme="light">
      <View testID="all">
        <LevelCard card={bridgeCard(t, a)} paused={false} onOpen={onOpen} />
      </View>
    </ThemeProvider>,
  );

beforeEach(() => onOpen.mockClear());

describe('the obstacle key', () => {
  it('is the assessment’s', () => {
    for (const key of [...KEYS, null])
      expect(bridgeCard(t, withObstacle(key)).obstacleKey).toBe(key);
  });
  it('is "unplanned" without the quiz (D2)', () => {
    expect(bridgeCard(t, null).obstacleKey).toBe('unplanned');
  });
});

it('the rings, then the overline, the identity, its tagline and Next', async () => {
  await show(GRINDER);
  expect(screen.getByTestId('home-bridge-scene')).toHaveStyle({ width: 120, height: 120 });
  const texts = screen.getAllByText(/./, { exact: false }).map((n) => n.children.join(''));
  expect(texts.slice(0, 4)).toEqual([
    'Your money level',
    'You are The Grinder',
    bridgeCard(t, GRINDER).tagline,
    'Next: emergency fund ₹50,000 → The Strategist · about 7 months',
  ]);
});

it('the card and the Next step row each open P-Level', async () => {
  const user = userEvent.setup();
  await show(GRINDER);
  await user.press(screen.getByTestId('home-bridge-open'));
  const row = screen.getByTestId('home-next-step');
  expect(row).toHaveProp('accessibilityRole', 'button');
  expect(row).toHaveAccessibleName('Next step. Unexpected expenses could undo your progress.');
  await user.press(row);
  expect(onOpen).toHaveBeenCalledTimes(2);
});

it.each(KEYS)('%s: the row has its icon and its line', async (key) => {
  await show(withObstacle(key));
  expect(screen.getByTestId(`obstacle-${key}`, { includeHiddenElements: true })).toBeOnTheScreen();
  expect(screen.getByText(bridgeCard(t, withObstacle(key)).obstacle)).toBeOnTheScreen();
});

it.each([
  ['no quiz', null],
  ['nothing in the way', withObstacle(null)],
])('%s: the line is in the card, and there is no Next step row', async (_, a) => {
  await show(a);
  expect(screen.queryByTestId('home-next-step')).toBeNull();
  expect(screen.getByText(bridgeCard(t, a).obstacle)).toBeOnTheScreen();
});

it('no level or arc count in what is shown or read out', async () => {
  for (const a of [null, GRINDER]) {
    await show(a);
    for (const w of allWords('all')) {
      expect(w).not.toMatch(FORBIDDEN);
      // The only digits are the next step's own amount and months.
      expect(w.replace(/₹50,000|about 7 months/g, '')).not.toMatch(/\d/);
    }
    await screen.unmount();
  }
});

describe('a provisional result (PRD §3.2: chip + DIS-5 wherever the identity shows)', () => {
  it('shows the Provisional chip with the identity, and DIS-5 under the card', async () => {
    await show({ ...GRINDER, provisional: true });
    expect(screen.getByTestId('home-provisional')).toHaveTextContent('Provisional');
    expect(screen.getByTestId('home-dis-5')).toBeOnTheScreen();
  });

  it('the chip opens the Not sure answers in P-PlanInputs, not P-Level (journeys J3 step 5)', async () => {
    const push = jest.spyOn(router, 'push').mockImplementation(() => {});
    await show({ ...GRINDER, provisional: true });
    await userEvent.setup().press(screen.getByRole('button', { name: 'Provisional' }));
    expect(push).toHaveBeenCalledWith('/plan/inputs?open=unknown');
    expect(onOpen).not.toHaveBeenCalled();
    push.mockRestore();
  });

  it('neither for a confirmed result, nor without the quiz', async () => {
    const view = await show({ ...GRINDER, provisional: false });
    expect(screen.queryByTestId('home-provisional')).toBeNull();
    expect(screen.queryByTestId('home-dis-5')).toBeNull();
    await view.unmount();
    await show(null);
    expect(screen.queryByTestId('home-provisional')).toBeNull();
  });
});
