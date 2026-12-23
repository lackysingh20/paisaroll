/**
 * P-LevelUp's order and its one haptic (direction-ac.md §3.4; motion-haptics.md §6, §7). Expo Router's
 * testing library replaces Reanimated with one that jumps to the end, so the screen is rendered alone.
 */
import { haptic, ThemeProvider } from '@paisaroll/ui';
import { act, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, AppState, type AppStateStatus } from 'react-native';

import '@/core/i18n';
import { PARITY } from '@/features/quiz/model/fixtures';

import type { ApiAssessment } from './assessment';
import { LevelUpScreen } from './LevelUpScreen';
import { apiAssessmentFor } from './testing/api-assessment';
import { allWords } from './testing/words';

let mockFocused = true;
let mockOnFocus: (() => void) | undefined;
let mockAssessment: ApiAssessment;
jest.mock('@paisaroll/ui', () => ({ ...jest.requireActual('@paisaroll/ui'), haptic: jest.fn() }));
jest.mock('react-native/Libraries/ReactNative/RendererProxy', () => ({
  ...jest.requireActual('react-native/Libraries/ReactNative/RendererProxy'),
  findNodeHandle: (ref: unknown) => ref,
}));
jest.mock('expo-router', () => ({
  useIsFocused: () =>
    jest.requireActual<typeof import('react')>('react').useSyncExternalStore(
      (changed) => {
        mockOnFocus = changed;
        return () => undefined;
      },
      () => mockFocused,
    ),
  Redirect: () => null,
  router: { replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn() },
  useLocalSearchParams: () => ({}),
}));
jest.mock('@/core/session/SessionProvider', () => ({ useSession: () => ({ userId: 'user' }) }));
jest.mock('@/features/spends/data/remote', () => ({
  useRemote: () => ({ state: { kind: 'ready', data: mockAssessment } }),
}));
jest.mock('@/features/you/InviteSheet', () => ({
  useInviteSheet: () => ({ offer: jest.fn(), sheet: null }),
}));

const ROSE = apiAssessmentFor(
  { ...PARITY, emergencyFund: { kind: 'amount', paise: 5_000_000 } },
  { previousIdentity: 'grinder', trigger: 'plan_inputs_saved' },
);
const wait = (ms: number) => act(async () => void jest.advanceTimersByTime(ms));
const focus = (on: boolean) =>
  act(async () => {
    mockFocused = on;
    mockOnFocus?.();
  });
/** The heading (450), the arcs (1000), the glow (450) and the tick (300). */
const ALL = 2200;
const page = () => (
  <ThemeProvider scheme="light">
    <LevelUpScreen />
  </ThemeProvider>
);
const reduceMotion = (on: boolean) =>
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(on);

beforeEach(() => {
  jest.useFakeTimers();
  mockFocused = true;
  mockAssessment = ROSE;
  (haptic as jest.Mock).mockClear();
  reduceMotion(false);
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

it('one success haptic, as the tick completes; then the tagline and See what’s next', async () => {
  await render(page());
  expect(screen.getByTestId('level-up-title')).toHaveTextContent("You're now The Strategist");
  expect(screen.getByText('New money level')).toBeOnTheScreen();
  await wait(ALL - 100);
  expect(haptic).not.toHaveBeenCalled();
  expect(screen.getByTestId('level-up-after')).toHaveStyle({ opacity: 0 });
  await wait(180);
  expect(haptic).toHaveBeenCalledTimes(1);
  expect(haptic).toHaveBeenCalledWith('celebrate');
  expect(screen.getByTestId('level-up-after')).toHaveStyle({ opacity: 1 });
  await wait(5000);
  await screen.rerender(page());
  expect(haptic).toHaveBeenCalledTimes(1);
});

it('Reduce Motion: a fade, and still one haptic', async () => {
  reduceMotion(true);
  await render(page());
  await wait(100);
  expect(haptic).not.toHaveBeenCalled();
  await wait(300);
  expect(haptic).toHaveBeenCalledTimes(1);
  await wait(5000);
  expect(haptic).toHaveBeenCalledTimes(1);
});

it('left before the tick: no haptic, then or on coming back', async () => {
  await render(page());
  await wait(600);
  await focus(false);
  await wait(100);
  await focus(true);
  await wait(5000);
  expect(haptic).not.toHaveBeenCalled();
});

it('sent to the background before the tick: no haptic', async () => {
  const listeners: ((state: AppStateStatus) => void)[] = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation((event, handler) => {
    if (event === 'change') listeners.push(handler as (state: AppStateStatus) => void);
    return { remove: jest.fn() } as never;
  });
  const before = AppState.currentState;
  await render(page());
  await wait(600);
  AppState.currentState = 'background';
  await act(async () => listeners.forEach((l) => l('background')));
  await wait(5000);
  AppState.currentState = before;
  expect(haptic).not.toHaveBeenCalled();
});

it('no haptic for a level-down', async () => {
  mockAssessment = apiAssessmentFor(PARITY, { previousIdentity: 'strategist' });
  await render(page());
  await wait(5000);
  expect(screen.queryByTestId('level-up')).toBeNull();
  expect(haptic).not.toHaveBeenCalled();
});

it('no digit in what is shown or read out', async () => {
  await render(page());
  await wait(ALL + 500);
  expect(allWords('level-up').join(' ')).not.toMatch(/\d/);
});

it('starts with focus on the heading; See what’s next can’t be reached until it shows', async () => {
  const focus = jest
    .spyOn(AccessibilityInfo, 'setAccessibilityFocus')
    .mockClear()
    .mockImplementation(() => undefined);
  await render(page());
  expect(focus).toHaveBeenCalledTimes(1);
  const target = focus.mock.calls[0]?.[0] as unknown as { props: { testID?: string } };
  expect(target.props.testID).toBe('level-up-title');
  expect(screen.queryByTestId('level-up-next')).toBeNull();
  expect(screen.getByTestId('level-up-done')).toBeOnTheScreen();
  await wait(ALL + 500);
  expect(screen.getByTestId('level-up-next')).toBeOnTheScreen();
});
