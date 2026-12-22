/**
 * The ladder's five rows (components.md §19; direction-ac.md §3.5; motion-haptics.md §6.1), which open
 * an identity's name and tagline and nothing else (CL 98, Q38).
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

it.each(IDENTITY_KEYS)('%s: five rows, their rings filled up to the user’s', async (key) => {
  await show(<Ladder current={key} animate={false} />);
  const at = IDENTITY_KEYS.indexOf(key);
  expect(screen.getAllByTestId('ladder-ring', HIDDEN)).toHaveLength(5);
  expect(screen.getAllByTestId('ladder-lit', HIDDEN)).toHaveLength(at + 1);
  IDENTITY_KEYS.forEach((k, i) => {
    const row = within(screen.getByTestId(`ladder-name-${k}`));
    expect(row.queryAllByTestId('ladder-lit', HIDDEN)).toHaveLength(i <= at ? 1 : 0);
    expect(row.queryAllByText("You're here")).toHaveLength(i === at ? 1 : 0);
  });
  expect(allWords('all').join(' ')).not.toMatch(/[\d₹$€£]/);
});

it('says where the user is, on the whole and on their row', async () => {
  await show(<Ladder current="grinder" animate={false} />);
  expect(screen.getByTestId('reveal-ladder')).toHaveProp(
    'accessibilityLabel',
    "Money levels: The Rookie, The Grinder, you're here, The Strategist, The Money Master, The High Roller.",
  );
  expect(screen.getByTestId('ladder-name-grinder')).toHaveAccessibleName(
    "The Grinder, you're here",
  );
  expect(screen.getByTestId('ladder-name-rookie')).toHaveAccessibleName('The Rookie');
});

it('on the reveal the rows light in order, 70 ms apart, over medium each', async () => {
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
