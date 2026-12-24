/** Links from outside the app: only the routes screens.md gives an address to open, nothing else. */
import { act, screen, waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { createSecureTokenStore } from '@/core/api';
import { platformFetch } from '@/core/api/platform-fetch';
import { getPendingReferral } from '@/core/auth/referral';
import { resetLaunchForTests } from '@/features/home/launch';
import { markIntroSeen } from '@/features/intro/model/introSeen';
import { resetMemoryCacheForTests } from '@/features/spends/data/remote';
import { resetEntriesOutboxForTests } from '@/features/spends/testing/memory-outbox';

import { LINK_ROUTES, NOT_LINKED, pathForLink } from './incoming';

// The app's tsconfig has no Node types; Jest runs on Node, so these few are declared here.
declare function require(id: 'node:fs'): {
  readFileSync(path: string, encoding: 'utf8'): string;
  readdirSync(path: string, options: { recursive: true }): string[];
};
declare function require(id: 'node:path'): { join(...parts: string[]): string };
declare const __dirname: string;
const { readFileSync, readdirSync } = require('node:fs');
const { join } = require('node:path');

// The filter as the app has it (jest.setup.ts lets a test's own start route through).
jest.mock('@/app/+native-intent', () => jest.requireActual('@/app/+native-intent'));
jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('@/features/spends/testing/memory-outbox')>(
      '@/features/spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);

type LinkListener = (event: { url: string }) => void;
const listeners = new Set<LinkListener>();
const linking = jest.requireMock<{
  addEventListener: unknown;
  getLinkingURL: () => string | null;
}>('expo-linking');
// As in home/link-arrival.test.tsx: the testing library stubs the listener with a no-op.
linking.addEventListener = (_type: 'url', listener: LinkListener) => {
  listeners.add(listener);
  return { remove: () => void listeners.delete(listener) };
};
let launchLink: string | null = null;
linking.getLinkingURL = () => launchLink;
const openLink = (url: string) => act(async () => listeners.forEach((l) => l({ url })));

const APP = './src/app';
/** Launches the app from a link: with no start route of its own, the router asks the phone. */
const launchFrom = (url: string) => {
  launchLink = url;
  return renderRouter(APP, { initialUrl: null as never });
};
const ID = '0193a8f2-7c3d-7000-8000-000000000001';

const GOOD: [url: string, path: string][] = [
  ['paisaroll://', '/'],
  ['paisaroll:///', '/'],
  ['paisaroll://home', '/home'],
  ['paisaroll:///plan', '/plan'],
  ['paisaroll://plan/', '/plan'],
  ['paisaroll://spends?view=insights', '/spends?view=insights'],
  ['paisaroll://quiz?step=3', '/quiz?step=3'],
  ['paisaroll://plan/inputs/2', '/plan/inputs/2'],
  [
    'paisaroll://entries?category=eating_out&cycle=2026-12-01',
    '/entries?category=eating_out&cycle=2026-12-01',
  ],
  ['paisaroll://entry/new?type=income', '/entry/new?type=income'],
  ['paisaroll://goals/new?suggested=emergency', '/goals/new?suggested=emergency'],
  [`paisaroll://goals/${ID}/deposit?mode=withdrawal`, `/goals/${ID}/deposit?mode=withdrawal`],
  [`paisaroll://check-in/${ID}`, `/check-in/${ID}`],
  ['paisaroll://monthly-read/2026-11-01', '/monthly-read/2026-11-01'],
  ['paisaroll://insights/bucket/daily_needs', '/insights/bucket/daily_needs'],
  ['paisaroll://rewards/badge/streak_7', '/rewards/badge/streak_7'],
  ['paisaroll://you/help/delete-account', '/you/help/delete-account'],
  ['paisaroll://r/ASHA2345', '/r/ASHA2345'],
  ['https://paisaroll.com/r/ASHA2345', '/r/ASHA2345'],
  ['https://paisaroll.com/r/asha2345?utm_source=wa#top', '/r/asha2345'],
  // What a link doesn't document is left behind: here, text put into the user's own entry.
  ['paisaroll://voice?text=Lunch%20250', '/voice'],
  ['paisaroll://bills/new?amount=99900&category=rent', '/bills/new'],
  ['paisaroll://plan?__proto__=x&constructor=y', '/plan'],
];

const BAD: string[] = [
  // Steps of sign-in and of the first launch, reached only from inside the app.
  'paisaroll://phone',
  'paisaroll://otp',
  'paisaroll://consents',
  'paisaroll://profile',
  'paisaroll://intro',
  'paisaroll://welcome',
  'paisaroll://(auth)/otp',
  'paisaroll://%28auth%29/otp',
  'paisaroll://reveal',
  `paisaroll://statement/${ID}/review`,
  // Not product screens.
  'paisaroll://storybook',
  'paisaroll://_sitemap',
  'paisaroll://+not-found',
  'paisaroll://nothing/here',
  'paisaroll://toString',
  // Ways round the list.
  'paisaroll://plan/../otp',
  'paisaroll://plan/%2e%2e/otp',
  'paisaroll://plan//inputs',
  'paisaroll://plan%2Finputs',
  'paisaroll://plan\\inputs',
  'paisaroll://user@plan',
  'paisaroll://plan:80',
  'paisaroll:plan',
  'paisaroll:////example.com/x',
  ' paisaroll://plan',
  'paisaroll://plan\n',
  '/plan',
  '//example.com/plan',
  'plan',
  '',
  // Values the screens don't take.
  'paisaroll://goals/1',
  'paisaroll://goals/<script>',
  `paisaroll://goals/${ID}/delete`,
  'paisaroll://quiz?step=9',
  'paisaroll://plan/inputs/0',
  'paisaroll://spends?view=admin',
  'paisaroll://entries?day=2026-12-01T00:00',
  'paisaroll://entries?category=travel&category=food',
  'paisaroll://monthly-read/latest',
  'paisaroll://r/ASHA234',
  `paisaroll://plan?${'x'.repeat(2100)}`,
  // Other schemes and hosts.
  'PaisaRoll.evil://home',
  'http://paisaroll.com/r/ASHA2345',
  'https://paisaroll.com/plan',
  'https://paisaroll.com.example.com/r/ASHA2345',
  'https://paisaroll.com@example.com/r/ASHA2345',
  'https://example.com/r/ASHA2345',
  'javascript:alert(1)',
  'file:///plan',
];

describe('pathForLink', () => {
  it.each(GOOD)('opens %s', (url, path) => expect(pathForLink(url)).toBe(path));
  it.each(BAD)('drops %j', (url) => expect(pathForLink(url)).toBeNull());

  it('decides on every route of the app: opened by a link, or not', () => {
    const files = readdirSync(join(__dirname, '../../app'), { recursive: true });
    const routes = files
      .filter((f) => f.endsWith('.tsx') && !/(^|\/)[_+]/.test(f))
      .map((f) =>
        f
          .replace(/\.tsx$/, '')
          .split('/')
          .filter((s) => s !== 'index' && !s.startsWith('('))
          .join('/'),
      );
    expect(routes.length).toBeGreaterThan(50);
    expect([...LINK_ROUTES, ...NOT_LINKED].sort()).toEqual([...routes].sort());
  });

  it('opens every link notifications.md sends', () => {
    const doc = readFileSync(
      join(__dirname, '../../../../../docs/product/notifications.md'),
      'utf8',
    );
    const links = [...new Set(doc.match(/paisaroll:\/\/[a-z][^`\s]*/g))];
    expect(links.length).toBeGreaterThan(10);
    const filled = links.map((l) => l.replace(/\{cycleId\}/, '2026-11-01').replace(/\{\w+\}/, ID));
    expect(filled.filter((l) => pathForLink(l) === null)).toEqual([]);
  });

  it('opens every link the nightly flows send', () => {
    const flows = join(__dirname, '../../../../../e2e/flows');
    const links = readdirSync(flows, { recursive: true })
      .filter((f) => f.endsWith('.yaml'))
      .flatMap((f) => readFileSync(join(flows, f), 'utf8').match(/paisaroll:\/\/[^\s"'`)]+/g) ?? [])
      .map((l) =>
        l.replace('${INVITE_CODE}', 'ASHA2345').replace(/\$?\{(CYCLE|cycleId)\}/, '2026-11-01'),
      );
    expect(links.length).toBeGreaterThan(50);
    expect([...new Set(links)].filter((l) => pathForLink(l) === null)).toEqual([]);
  });
});

describe('in the app', () => {
  beforeEach(async () => {
    resetLaunchForTests();
    resetMemoryCacheForTests();
    resetEntriesOutboxForTests();
    listeners.clear();
    launchLink = null;
    markIntroSeen();
    (platformFetch as jest.Mock).mockImplementation(
      async () => new Response(null, { status: 404 }),
    );
    await createSecureTokenStore().save({
      accessToken: 'test-access',
      accessExpiresAt: Date.now() + 3_600_000,
      refreshToken: 'test-refresh',
      userId: ID,
    });
  });
  afterEach(() => createSecureTokenStore().clear());

  it('open app: a good link opens its screen, a bad one moves nothing', async () => {
    await renderRouter(APP, { initialUrl: '/' });
    await screen.findByTestId('home-greeting');
    await openLink('paisaroll://rewards');
    await waitFor(() => expect(screen).toHavePathname('/rewards'));
    for (const url of ['paisaroll://otp', 'paisaroll://_sitemap', 'paisaroll://nothing', '/otp']) {
      await openLink(url);
      expect(screen).toHavePathname('/rewards');
    }
  });

  it('launch: a good link opens its screen', async () => {
    await launchFrom('paisaroll://rewards');
    await waitFor(() => expect(screen).toHavePathname('/rewards'));
  });

  it.each(['paisaroll://otp', 'paisaroll://_sitemap', 'paisaroll://nothing', '/otp'])(
    'launch: %s opens the app as its icon does',
    async (url) => {
      await launchFrom(url);
      expect(await screen.findByTestId('home-greeting')).toBeOnTheScreen();
      expect(screen).toHavePathname('/');
    },
  );

  it('an invite link still keeps its code', async () => {
    await renderRouter(APP, { initialUrl: '/' });
    await screen.findByTestId('home-greeting');
    await openLink('https://paisaroll.com/r/ASHA2345');
    await waitFor(() => expect(getPendingReferral()).toBe('ASHA2345'));
    expect(screen).toHavePathname('/');
  });
});
