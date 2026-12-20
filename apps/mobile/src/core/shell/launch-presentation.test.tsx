import { screen, waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { resetLaunchForTests } from '@/features/home/launch';
import { clearIntroSeenForTests, markIntroSeen } from '@/features/intro/model/introSeen';
import { resetDraftStoreForTests } from '@/features/quiz/model/draft-store';

const APP = './src/app';
const FIRST_SCREEN_WARNING = /is the first screen in its native stack/;

/** Every native stack screen's presentation, outermost first. */
function presentations(node: unknown, out: string[] = []): string[] {
  if (!node || typeof node !== 'object') return out;
  if (Array.isArray(node)) {
    node.forEach((n) => presentations(n, out));
    return out;
  }
  const host = node as { props: Record<string, unknown>; children: unknown[] | null };
  const p = host.props.stackPresentation as string | undefined;
  if (p) out.push(p);
  (host.children ?? []).forEach((c) => presentations(c, out));
  return out;
}

// WS7 request 2: a signed-out launch replaces Home with a flow, which made `(flows)` the first
// screen of the root stack with a modal presentation, and Expo Router warned.
describe('a signed-out launch lands on a flow without the first-screen modal warning', () => {
  let warn: jest.SpyInstance;
  beforeEach(() => {
    resetLaunchForTests();
    resetDraftStoreForTests();
    clearIntroSeenForTests();
    warn = jest.spyOn(console, 'warn');
  });
  afterEach(() => warn.mockRestore());

  it.each([
    ['first launch', '/intro', () => undefined],
    ['intro seen', '/welcome', markIntroSeen],
  ])('%s: %s, shown as a card, no warning', async (_, path, setup) => {
    setup();
    await renderRouter(APP, { initialUrl: '/' });
    await waitFor(() => expect(screen).toHavePathname(path));
    const messages = warn.mock.calls.map((c) => String(c[0]));
    expect(messages.filter((m) => FIRST_SCREEN_WARNING.test(m))).toEqual([]);
    expect(presentations(screen.toJSON())[0]).toBe('push');
  });

  it('a flow opened over Home is still a full-screen modal', async () => {
    markIntroSeen();
    await renderRouter(APP, { initialUrl: '/quiz' });
    await waitFor(() => expect(screen).toHavePathname('/quiz'));
    expect(presentations(screen.toJSON())).toContain('fullScreenModal');
  });
});
