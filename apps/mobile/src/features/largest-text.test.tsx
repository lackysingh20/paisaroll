/**
 * Nothing is cut off at the largest text a phone offers (docs/design/accessibility.md §7; WCAG 1.4.4),
 * on every screen: no text held to a number of lines, and none in a box of a set height.
 */
import { ThemeProvider } from '@paisaroll/ui';
import type { Story } from '@paisaroll/ui/stories/csf';
import { act, render, screen, userEvent } from '@testing-library/react-native';
import { ScrollView } from 'react-native';

import { cutText, enlarge, LARGEST } from '@/core/testing/largest-text';

import {
  endEveryScreen,
  EVERY_SCREEN,
  everyScreen,
  show,
  startEveryScreen,
  type EveryScreen,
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

// The app has no Node types; Jest runs on Node, so these few are declared here.
declare function require(id: 'node:fs'): { readdirSync(path: string): string[] };
declare function require(id: string): Record<string, unknown>;
declare const __dirname: string;

const at = (id: string) => EVERY_SCREEN.find((s) => s.id === id)!;
/** What opens on top of a screen, or takes its place, once something is pressed. */
const OPENED: [string, EveryScreen, () => ReturnType<typeof screen.getByTestId>][] = [
  ['P-DayMap, as a calendar', at('P-DayMap'), () => screen.getByTestId('daymap-list-toggle')],
  ['P-Bills, Mark paid', at('P-Bills'), () => screen.getAllByTestId('bill-mark-paid')[0]!],
  [
    'P-GoalDetail, Delete',
    at('P-GoalDetail'),
    () => screen.getByRole('button', { name: 'Delete' }),
  ],
  ['P-AddSheet, the goals', at('P-AddSheet'), () => screen.getByTestId('add-goal')],
  ['P-Themes, Buy', at('P-Themes'), () => screen.getByTestId('rewards-theme-buy-sunset')],
  ['P-Plan, How we calculated this', at('P-Plan'), () => screen.getByTestId('plan-how')],
];

const dir = `${__dirname}/../../../../packages/ui/stories`;
const { readdirSync } = require('node:fs');
const stories = readdirSync(dir)
  .filter((f) => f.endsWith('.stories.tsx'))
  .flatMap((f) =>
    Object.entries(require(`${dir}/${f}`))
      .filter(([name]) => name !== 'default')
      .map(([name, story]) => [`${f.replace('.stories.tsx', '')}, ${name}`, story as Story]),
  ) as [string, Story][];

/**
 * What isn't cut:
 * - P-Share's card is a picture of a set size, whose words are its label (§7).
 * - The Edit and Delete behind a swiped row can be wider than the screen; tapping the row does both.
 * - The day map's calendar is 4 dp wider than its column on a 360 dp phone, inside the screen's own
 *   margins (docs/qa/accessibility-audit.md, OQ-C).
 */
const NOT_CUT = [
  /^scale: .* in share-card$/,
  /^wide: entry-.*-actions$/,
  /^wide: SMTWTFS.* in loaded-content$/,
];
const findings = () => cutText().filter((f) => !NOT_CUT.some((known) => known.test(f)));

describe.each(LARGEST)('at %s', (_, fontScale) => {
  let putBack: () => void;
  beforeEach(async () => {
    putBack = enlarge(fontScale);
    await startEveryScreen();
  });
  afterEach(async () => {
    await endEveryScreen();
    putBack();
  });

  it.each(everyScreen)('%s', async (_name, s) => {
    await show(s);
    expect(findings()).toEqual([]);
  });
  it.each(OPENED)('%s', async (_name, s, opener) => {
    await show(s);
    await userEvent.setup({ advanceTimers: jest.advanceTimersByTime }).press(opener());
    await act(async () => void jest.advanceTimersByTime(4_000));
    expect(findings()).toEqual([]);
  });

  it.each(stories)('the UI kit’s %s', async (_name, story) => {
    // As a component: the React Compiler gives some stories hooks of their own.
    const Shown = story.render;
    await render(
      <ThemeProvider>
        <ScrollView>
          <Shown />
        </ScrollView>
      </ThemeProvider>,
    );
    expect(findings()).toEqual([]);
  });
});
