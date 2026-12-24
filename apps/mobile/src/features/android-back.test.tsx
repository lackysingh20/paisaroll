/**
 * Android's back button, on every screen (day five, lane A): it closes a sheet, steps back in the
 * quiz, the intro and the stories, and otherwise leaves the screen for the one underneath. It never
 * leaves the app from inside a flow. No flow has a confirm on the way out in the docs, so none is
 * expected. Sources: components.md §26 and §27 (sheets), PRD §4.3 rule 1 (quiz), screens.md Exits.
 */
import { act, screen, userEvent } from '@testing-library/react-native';
import { router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { BackHandler } from 'react-native';

import { resetLaunchForTests } from './home/launch';
import { signOut } from './home/testing/signed-in-home';
import { clearIntroSeenForTests } from './intro/model/introSeen';
import {
  endEveryScreen,
  EVERY_SCREEN,
  everyScreen,
  show,
  startEveryScreen,
} from './testing/every-screen';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('./spends/testing/memory-outbox')>(
      './spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);
jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 5 },
  setNotificationChannelAsync: jest.fn(async () => null),
  getPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
}));

/** In the order they were added; Android asks the newest first (React Native's BackHandler). */
type Handler = Parameters<typeof BackHandler.addEventListener>[1];
const handlers: Handler[] = [];
let listen: jest.SpyInstance;

beforeEach(async () => {
  handlers.length = 0;
  listen = jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_, handler) => {
    handlers.push(handler);
    return { remove: () => void handlers.splice(handlers.indexOf(handler), 1) };
  });
  await startEveryScreen();
});
afterEach(async () => {
  listen.mockRestore();
  await endEveryScreen();
});

const settle = () => act(async () => void jest.advanceTimersByTime(1_500));
const path = () => (screen as unknown as { getPathname(): string }).getPathname();
/** The kit's sheets are React Native Modals, which jest draws only while they are up. */
const sheets = () =>
  screen.container.queryAll((n) => n.type === 'Modal' && n.props.visible !== false);

/** Presses back. An open Modal gets it first, as on a phone. False: the app closes. */
async function back(): Promise<boolean> {
  let handled = true;
  await act(async () => {
    const sheet = sheets().at(-1);
    if (sheet) (sheet.props as { onRequestClose(): void }).onRequestClose();
    else handled = [...handlers].reverse().some((h) => h({} as never) === true);
  });
  await settle();
  return handled;
}
const press = async (id: string) => {
  await userEvent
    .setup({ advanceTimers: jest.advanceTimersByTime })
    .press(
      /^[a-z0-9_-]+$/.test(id)
        ? await screen.findByTestId(id)
        : (await screen.findAllByRole('button', { name: id }))[0]!,
    );
  await settle();
};
const find = (id: string) => EVERY_SCREEN.find((s) => s.id === id)!;
const routed = everyScreen.filter(([, s]) => typeof s.open === 'string');

describe('over another screen, back returns to it', () => {
  const TABS = ['P-Home', 'P-FirstSpend', 'P-Spends', 'P-Goals', 'P-Insights', 'P-You'];
  /** Signed in and past the code by now, so there is nothing to go back to (PRD §5.4). */
  const STAYS = ['P-Name'];
  const over = routed.filter(
    ([, s]) => !TABS.includes(s.id) && !STAYS.includes(s.id) && !s.press && !s.signedOut,
  );
  it.each(over.filter(([, s]) => !/^P-Quiz[2-5]/.test(s.id)))('%s', async (_, s) => {
    await s.before?.();
    await renderRouter('./src/app', { initialUrl: '/goals' });
    await settle();
    await act(async () => router.push(s.open as never));
    await settle();
    expect(path()).not.toBe('/goals');
    expect(await back()).toBe(true);
    expect(path()).toBe('/goals');
  });
});

describe('opened on its own, back never leaves the app from inside a flow', () => {
  it.each(routed)('%s', async (_, s) => {
    await show(s);
    let from = path();
    // Longer than any flow: five quiz steps, five story cards.
    for (let i = 0; i < 10 && (await back()); i++) from = path();
    if (s.id === 'P-Name') expect(from).toBe('/profile');
    else expect(['/', '/welcome', '/intro']).toContain(from);
  });
});

const STATEMENT = '0193a1b2-0000-7000-8000-0000000000bb';

describe('a sheet on a screen: back closes it and nothing else', () => {
  it.each([
    ['P-Reveal', 'reveal-how'],
    ['P-Reveal', 'reveal-start-again'],
    ['P-Plan', 'plan-how'],
    ['P-Home', 'add-button'],
    ['P-Spends', 'add-button'],
    ['P-Bills', 'Mark paid'],
    ['P-GoalDetail', 'Delete'],
    ['P-You', 'Log out'],
    ['P-Privacy', `privacy-statement-delete-${STATEMENT}`],
  ])('%s, %s', async (id, opener) => {
    await show(find(id));
    const before = path();
    expect(sheets()).toHaveLength(0);
    await press(opener);
    expect(sheets()).toHaveLength(1);
    expect(await back()).toBe(true);
    expect(sheets()).toHaveLength(0);
    expect(path()).toBe(before);
  });
});

describe('steps', () => {
  it('the quiz: one step at a time, then out', async () => {
    await show(find('P-Quiz5'));
    for (const step of [4, 3, 2, 1]) {
      expect(await back()).toBe(true);
      expect(await screen.findByTestId(`quiz-step-${step}`)).toBeOnTheScreen();
    }
    expect(await back()).toBe(true);
    expect(path()).toBe('/');
  });

  it('the intro on first launch: one card at a time, then out of the app', async () => {
    await signOut();
    clearIntroSeenForTests();
    resetLaunchForTests();
    await renderRouter('./src/app', { initialUrl: '/' });
    await screen.findByTestId('intro-next');
    await press('intro-next');
    await press('intro-next');
    expect(await back()).toBe(true);
    expect(await back()).toBe(true);
    expect(await back()).toBe(false);
  });

  it('P-Welcome on a later launch: out of the app', async () => {
    await signOut();
    resetLaunchForTests();
    await renderRouter('./src/app', { initialUrl: '/' });
    await screen.findByTestId('welcome-find');
    await settle();
    expect(await back()).toBe(false);
  });

  it.each([
    ['P-MonthlyRead', 'monthly-read-next', 'monthly-read-back'],
    ['P-CheckIn', 'check-in-next', 'check-in-back'],
  ])('%s: one card back, then out', async (id, next, previous) => {
    await show(find(id));
    await press(next);
    expect(screen.queryByTestId(previous)).toBeOnTheScreen();
    expect(await back()).toBe(true);
    expect(screen.queryByTestId(previous)).toBeNull();
    expect(await back()).toBe(true);
    expect(path()).toBe('/');
  });
});

describe('a screen opened from a step has its own back', () => {
  it.each([
    ['intro-find', '/quiz'],
    ['intro-later', '/phone'],
    ['intro-login', '/phone'],
  ])('P-Intro, %s', async (id, to) => {
    await show(find('P-Intro'));
    await press('intro-next');
    await press('intro-next');
    await press(id);
    expect(path()).toBe(to);
    expect(await back()).toBe(true);
    expect(path()).toBe('/intro');
    expect(screen.getByTestId(id)).toBeOnTheScreen();
  });

  it('P-Quiz3, "Do it later", signed out', async () => {
    await show({ ...find('P-Quiz3'), signedOut: true });
    await press('quiz-later');
    expect(path()).toBe('/phone');
    expect(await back()).toBe(true);
    expect(path()).toBe('/quiz');
    expect(screen.getByTestId('quiz-step-3')).toBeOnTheScreen();
  });
});
