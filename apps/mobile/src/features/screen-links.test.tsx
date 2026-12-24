/**
 * Every route in the Route column of docs/product/screens.md §1–10 opens its screen from a link
 * (day five, lane A): one that starts the app, one while the app is open, and a tapped notification
 * that starts it. A route no link may open, and one the app doesn't have, get the fallback of
 * security.md §7 "Deep links": a launch opens Home, an open app stays where it is.
 * Which links each notification sends is notifications.md's (core/shell/notification-links.test.tsx).
 */
import { act, screen, waitFor } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';
import { renderRouter } from 'expo-router/testing-library';

import { LINK_ROUTES, NOT_LINKED, pathForLink } from '@/core/links/incoming';
import { currentScreenId } from '@/core/telemetry/screens';
import { resetLaunchForTests } from '@/features/home/launch';
import { saveDraft } from '@/features/quiz/model/draft-store';
import { PARITY } from '@/features/quiz/model/fixtures';

import { createMemoryOutbox, resetEntriesOutboxForTests } from './spends/testing/memory-outbox';
import {
  endEveryScreen,
  EVERY_SCREEN,
  type EveryScreen,
  startEveryScreen,
} from './testing/every-screen';
import { NOT_BUILT, screensColumn } from './testing/screens-doc';

jest.unmock('@/core/push/notification-responses');
jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('./spends/testing/memory-outbox')>(
      './spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);
// As in core/push/notification-taps.test.tsx, for the tap that starts the app.
jest.mock('expo-notifications', () => {
  const { useEffect, useState } = jest.requireActual<typeof import('react')>('react');
  let last: unknown = null;
  return {
    AndroidImportance: { DEFAULT: 5 },
    setNotificationChannelAsync: jest.fn(async () => null),
    getPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
    addNotificationResponseReceivedListener: () => ({ remove: () => undefined }),
    useLastNotificationResponse: () => {
      const [value, setValue] = useState<unknown>(undefined);
      useEffect(() => setValue(last), []);
      return value;
    },
    clearLastNotificationResponse: () => {
      last = null;
    },
    startFrom: (response: unknown) => {
      last = response;
    },
  };
});
const { startFrom } = Notifications as unknown as { startFrom(response: unknown): void };

type LinkListener = (event: { url: string }) => void;
const listeners = new Set<LinkListener>();
// As in home/link-arrival.test.tsx: the testing library stubs the listener with a no-op.
const linking = jest.requireMock<{
  addEventListener: unknown;
  getLinkingURL: () => string | null;
}>('expo-linking');
linking.addEventListener = (_type: 'url', listener: LinkListener) => {
  listeners.add(listener);
  return { remove: () => void listeners.delete(listener) };
};
let launchLink: string | null = null;
linking.getLinkingURL = () => launchLink;
/** With no start route of its own, the router asks the phone (core/links/incoming.test.tsx). */
const launchFrom = (url: string) => {
  launchLink = url;
  return renderRouter(APP, { initialUrl: null as never });
};

const APP = './src/app';
const HOME = 'home-bridge-open';

beforeEach(async () => {
  listeners.clear();
  launchLink = null;
  startFrom(null);
  resetLaunchForTests();
  await startEveryScreen();
});
afterEach(endEveryScreen);

const settle = () => act(async () => void jest.advanceTimersByTime(1_000));
const path = () =>
  (screen as unknown as { getPathnameWithParams(): string }).getPathnameWithParams();
const linkTo = (route: string) => `paisaroll:/${route}`;

/** Three ways a link opens the app. */
const WAYS: [string, (url: string) => Promise<void>][] = [
  [
    'a link starts the app',
    async (url) => {
      await launchFrom(url);
    },
  ],
  [
    'a link while the app is open',
    async (url) => {
      await renderRouter(APP, { initialUrl: '/' });
      await screen.findByTestId(HOME);
      await act(async () => listeners.forEach((l) => l({ url })));
    },
  ],
  [
    'a tapped notification starts the app',
    async (url) => {
      startFrom({
        actionIdentifier: 'expo.modules.notifications.actions.DEFAULT',
        notification: {
          date: Date.now(),
          request: { identifier: 'push-1', content: { data: { url, kind: 'N12', variant: 'v1' } } },
        },
      });
      await renderRouter(APP, { initialUrl: '/' });
    },
  ],
];

/** `/goals/0193…/edit` → `goals/[id]/edit`: the route in src/app a path belongs to. */
const routeOf = (open: string) =>
  LINK_ROUTES.filter((route) =>
    new RegExp(`^/${route.replace(/\[\w+\]/g, '[^/]+')}$`).test(open.split('?')[0]!),
  ).sort((a, b) => a.split('[').length - b.split('[').length)[0];

const LISTED: EveryScreen[] = [
  ...EVERY_SCREEN,
  { id: 'P-PlanInputs', open: '/plan/inputs/2', ready: 'plan-inputs-save' },
];
const linked = LISTED.filter(
  (s, i): s is EveryScreen & { open: string } =>
    typeof s.open === 'string' &&
    !s.signedOut &&
    !s.press &&
    pathForLink(linkTo(s.open)) !== null &&
    LISTED.findIndex((other) => other.open === s.open) === i,
);

describe.each(WAYS)('%s', (_, open) => {
  it.each(linked.map((s) => [s.id, s.open, s] as const))(
    '%s opens from %s',
    async (id, route, s) => {
      // Its card is made from the quiz answers on the phone.
      if (s.id === 'P-Share' && s.draft)
        await saveDraft({ answers: PARITY, step: 5, finished: true });
      await s.before?.();
      await open(linkTo(route));
      await screen.findByTestId(s.ready);
      await settle();
      // A step on its own goes to the list, which loads the saved answers (PlanStepScreen).
      expect(path()).toBe(pathForLink(linkTo(route))!.replace('/plan/inputs/2', '/plan/inputs'));
      // The five steps are one route, and so is Insights with Spends.
      const same = /^P-Quiz/.test(id) ? null : id === 'P-Insights' ? 'P-Spends' : id;
      if (same) expect(currentScreenId()).toBe(same);
    },
  );

  it('P-Entry opens from an entry’s own link', async () => {
    const outbox = createMemoryOutbox();
    const { id } = outbox.createEntry({
      type: 'expense',
      amountPaise: 25_000,
      category: 'food',
      note: 'Lunch',
      entryDate: '2026-12-10',
      source: 'manual',
    });
    resetEntriesOutboxForTests(outbox);
    await open(linkTo(`/entry/${id}`));
    await screen.findByTestId('entry-delete');
    await settle();
    expect(path()).toBe(`/entry/${id}`);
    expect(currentScreenId()).toBe('P-Entry');
  });

  it.each([
    ...NOT_LINKED.map((r) => r.replace('[id]', '0193a1b2-0000-7000-8000-0000000000aa')),
    'no-such-screen',
  ])('/%s doesn’t open: Home does', async (route) => {
    await open(linkTo(`/${route}`));
    expect(await screen.findByTestId(HOME)).toBeOnTheScreen();
    await settle();
    expect(path()).toBe('/');
  });
});

it('an open app stays where it is on a link it may not open', async () => {
  await renderRouter(APP, { initialUrl: '/rewards' });
  await screen.findByTestId('rewards-balance');
  for (const route of [...NOT_LINKED, 'no-such-screen']) {
    await act(async () => listeners.forEach((l) => l({ url: linkTo(`/${route}`) })));
    expect(path()).toBe('/rewards');
  }
});

describe('against screens.md', () => {
  const routes = Object.entries(screensColumn('Route'))
    .filter(([id]) => !NOT_BUILT.includes(id))
    .flatMap(([, cell]) => [...cell.matchAll(/`(\/[^`]*)`/g)].map((m) => m[1]!));
  const key = (route: string) =>
    route
      .split('?')[0]!
      .split('/')
      .filter((part) => part && !part.startsWith('('))
      .join('/');

  it('every route in the Route column is one a link opens, or one that is decided it may not', () => {
    expect(routes.length).toBeGreaterThan(65);
    const known = [...LINK_ROUTES, ...NOT_LINKED];
    expect([...new Set(routes.map(key))].filter((r) => !known.includes(r))).toEqual([]);
  });

  it('every parameter in the Route column is kept from a link', () => {
    const VALUES: Record<string, string> = {
      cycle: '2026-11-01',
      day: '2026-12-05',
      mode: 'deposit',
      type: 'income',
      view: 'insights',
      step: '2',
    };
    const asked = routes.filter((r) => r.includes('?') && r !== '?step=1');
    expect(asked.length).toBeGreaterThan(6);
    for (const route of asked) {
      const query = [...route.split('?')[1]!.matchAll(/(\w+)=/g)].map(
        ([, name]) => `${name}=${VALUES[name!] ?? 'emergency'}`,
      );
      const filled = `/${key(route).replace(/\[id\]/, '0193a1b2-0000-7000-8000-0000000000aa')}?${query.join('&')}`;
      expect(pathForLink(linkTo(filled))).toBe(filled);
    }
  });

  it('every route a link opens is opened above', () => {
    const opened = new Set([...linked.map((s) => routeOf(s.open)), 'entry/[id]']);
    // Redirects, each with its own test: home and the two old routes in
    // core/shell/notification-links.test.tsx, the invite in core/links/incoming.test.tsx.
    const redirects = ['home', 'check-in/[weekId]', 'monthly-read/[cycleId]', 'r/[code]'];
    expect(LINK_ROUTES.filter((r) => !opened.has(r) && !redirects.includes(r))).toEqual([]);
  });
});

it('Home, once more, from its own link', async () => {
  await launchFrom('paisaroll://home');
  await waitFor(() => expect(screen.getByTestId(HOME)).toBeOnTheScreen());
  await settle();
  expect(path()).toBe('/');
});
