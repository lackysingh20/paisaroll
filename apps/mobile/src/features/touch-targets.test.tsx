/**
 * Every control is at least 48 × 48 dp to a finger (docs/design/accessibility.md §8): on every screen,
 * and in every state the UI kit's stories show. At default text on a 360 dp phone, where controls are
 * at their smallest.
 */
import type { Story } from '@paisaroll/ui/stories/csf';
import { ThemeProvider } from '@paisaroll/ui';
import { render } from '@testing-library/react-native';
import { Dimensions } from 'react-native';

import { smallTargets } from '@/core/testing/touch-targets';

import { endEveryScreen, everyScreen, show, startEveryScreen } from './testing/every-screen';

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

// The app has no Node types; Jest runs on Node, so these few are declared here.
declare function require(id: 'node:fs'): { readdirSync(path: string): string[] };
declare function require(id: string): Record<string, unknown>;
declare const __dirname: string;

const before = Dimensions.get('window');
const window = { width: 360, height: 780, scale: 3, fontScale: 1 };
beforeEach(() => Dimensions.set({ window, screen: window }));
afterEach(() => Dimensions.set({ window: before, screen: before }));

describe('every screen', () => {
  beforeEach(startEveryScreen);
  afterEach(endEveryScreen);

  it.each(everyScreen)('%s', async (_, s) => {
    await show(s);
    expect(smallTargets()).toEqual([]);
  });
});

describe('every story of the UI kit', () => {
  const dir = `${__dirname}/../../../../packages/ui/stories`;
  const { readdirSync } = require('node:fs');
  const stories = readdirSync(dir)
    .filter((f) => f.endsWith('.stories.tsx'))
    .flatMap((f) =>
      Object.entries(require(`${dir}/${f}`))
        .filter(([name]) => name !== 'default')
        .map(([name, story]) => [`${f.replace('.stories.tsx', '')}, ${name}`, story as Story]),
    ) as [string, Story][];

  it.each(stories)('%s', async (_, story) => {
    // As a component: the React Compiler gives some stories hooks of their own.
    const Shown = story.render;
    await render(
      <ThemeProvider>
        <Shown />
      </ThemeProvider>,
    );
    expect(smallTargets()).toEqual([]);
  });
});
