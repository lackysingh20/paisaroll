/**
 * The drawn ladder (components.md §19; art-direction.md §3.4; motion-haptics.md §6.1) and its names,
 * which open an identity's name and tagline and nothing else (CL 98, Q38).
 */
import { durations } from '@paisaroll/design-tokens';
import { IDENTITIES, IDENTITY_KEYS } from '@paisaroll/engine';
import { ThemeProvider } from '@paisaroll/ui';
import { render, screen, userEvent, within } from '@testing-library/react-native';
import { AccessibilityInfo, Animated } from 'react-native';
import * as RN from 'react-native';

import '@/core/i18n';
import { allWords, FORBIDDEN } from '@/features/bridge/testing/words';

import { Ladder } from './ui/Ladder';

const HIDDEN = { includeHiddenElements: true };
const show = (ui: React.ReactElement) =>
  render(
    <ThemeProvider scheme="light">
      <RN.View testID="all">{ui}</RN.View>
    </ThemeProvider>,
  );
const user = () => userEvent.setup();

beforeEach(() => jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false));
afterEach(() => jest.restoreAllMocks());

it('five steps, with only the ones up to the user’s lit; no digit or currency sign', async () => {
  await show(<Ladder current="strategist" animate={false} />);
  expect(screen.getAllByTestId('ladder-step', HIDDEN)).toHaveLength(5);
  expect(screen.getAllByTestId('ladder-lit', HIDDEN)).toHaveLength(3);
  expect(allWords('all').join(' ')).not.toMatch(/[\d₹$€£]/);
});

it('the drawing is one image that says where the user is', async () => {
  await show(<Ladder current="grinder" animate={false} />);
  expect(screen.getByRole('image')).toHaveAccessibleName(
    "Money levels: The Rookie, The Grinder, you're here, The Strategist, The Money Master, The High Roller.",
  );
});

it('on the reveal the steps light in order, 70 ms apart, over medium each', async () => {
  const stagger = jest.spyOn(Animated, 'stagger');
  const timing = jest.spyOn(Animated, 'timing');
  await show(<Ladder current="high_roller" animate />);
  expect(stagger).toHaveBeenCalledTimes(1);
  expect(stagger.mock.calls[0]![0]).toBe(70);
  expect(stagger.mock.calls[0]![1]).toHaveLength(5);
  expect(timing.mock.calls.every(([, c]) => c.duration === durations.medium)).toBe(true);
});

it('opened again, or under Reduce Motion, it is already lit', async () => {
  const stagger = jest.spyOn(Animated, 'stagger');
  await show(<Ladder current="high_roller" animate={false} />);
  expect(stagger).not.toHaveBeenCalled();
  for (const lit of screen.getAllByTestId('ladder-lit', HIDDEN))
    expect(lit).toHaveStyle({ opacity: 1 });
});

it.each(IDENTITY_KEYS)('%s: its name opens its name and tagline only', async (key) => {
  await show(<Ladder current="grinder" animate={false} />);
  const name = screen.getByTestId(`ladder-name-${key}`);
  expect(name).toHaveProp('accessibilityRole', 'button');
  expect(name).toHaveStyle({ minHeight: 48 });
  await user().press(name);
  const sheet = await screen.findByTestId('ladder-sheet');
  const texts = within(sheet)
    .getAllByText(/./)
    .map((n) => n.children.join(''));
  expect(texts).toEqual([IDENTITIES[key].name, IDENTITIES[key].line, 'Close']);
  expect(allWords('ladder-sheet').join(' ')).not.toMatch(FORBIDDEN);
  await user().press(within(sheet).getByRole('button', { name: 'Close' }));
  expect(screen.queryByTestId('ladder-sheet')).toBeNull();
});

it('tapping a step in the drawing opens the same sheet', async () => {
  await show(<Ladder current="grinder" animate={false} />);
  await user().press(screen.getByTestId('ladder-tap-money_master', HIDDEN));
  expect(
    within(await screen.findByTestId('ladder-sheet')).getByText('The Money Master'),
  ).toBeOnTheScreen();
});

it('large text: the names become a list under the drawing', async () => {
  jest
    .spyOn(RN, 'useWindowDimensions')
    .mockReturnValue({ width: 360, height: 800, scale: 2, fontScale: 2 });
  await show(<Ladder current="grinder" animate={false} />);
  expect(screen.getByTestId('ladder-names')).not.toHaveStyle({ flexDirection: 'row' });
  expect(screen.getAllByTestId('ladder-step', HIDDEN)).toHaveLength(5);
});
