/**
 * Words on every screen stand out from what is behind them, in both themes: 4.5:1, or 3:1 for large
 * text (docs/design/accessibility.md §9). `e2e/sweeps/contrast.mjs` checks the same on the nightlies'
 * screenshots, which hold only the top of each screen and none of the screens that block capture. The
 * UI kit's stories have their own test (packages/ui/test/pairs.test.tsx).
 */
import { colors, contrastRatio, minimumRatio, type ColorScheme } from '@paisaroll/design-tokens';
import { screen } from '@testing-library/react-native';
import { StyleSheet, type TextStyle } from 'react-native';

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
let mockScheme: ColorScheme = 'light';
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: () => mockScheme,
}));

type Node = NonNullable<typeof screen.root>;

const HEX = /^#[0-9a-f]{6}$/i;

/** The words that are too faint: `words: colour on colour`. */
function faint(page: string) {
  const out: string[] = [];
  let read = 0;
  const walk = (n: Node, under: string, inherited: TextStyle) => {
    const own = (StyleSheet.flatten(n.props.style as TextStyle) ?? {}) as TextStyle;
    // Disabled controls are drawn at part strength and are exempt (brand-and-tokens.md §3.6).
    if (typeof own.opacity === 'number' && own.opacity < 1) return;
    const fill = own.backgroundColor;
    // A fill drawn over the whole parent first, such as a segment's pill, is what the rest stands on.
    let bg = typeof fill === 'string' && fill !== 'transparent' ? fill : under;
    const style = n.type === 'Text' ? { ...inherited, ...own } : own;
    const words = n.children.filter((c) => typeof c === 'string').join('');
    if (n.type === 'Text' && words.trim() && !style.fontFamily?.startsWith('MaterialSymbols')) {
      const fg = String(style.color);
      const least = minimumRatio[(style.fontSize ?? 0) >= 24 ? 'large' : 'normal'];
      read++;
      if (!HEX.test(fg) || !HEX.test(bg) || contrastRatio(fg, bg) < least)
        out.push(`${words}: ${fg} on ${bg}`);
    }
    for (const c of n.children) {
      if (typeof c === 'string') continue;
      walk(c, bg, n.type === 'Text' ? style : {});
      const s = (StyleSheet.flatten(c.props.style as TextStyle) ?? {}) as TextStyle;
      if (
        s.position === 'absolute' &&
        s.top === 0 &&
        s.bottom === 0 &&
        s.left === 0 &&
        s.right === 0
      )
        if (typeof s.backgroundColor === 'string' && (s.opacity ?? 1) === 1) bg = s.backgroundColor;
    }
  };
  if (screen.root) walk(screen.root, page, {});
  return { out, read };
}

describe.each(['light', 'dark'] as const)('%s', (scheme) => {
  beforeEach(async () => {
    mockScheme = scheme;
    await startEveryScreen();
  });
  afterEach(endEveryScreen);

  it.each(everyScreen)('%s', async (_, s) => {
    await show(s);
    const { out, read } = faint(colors[scheme].bg);
    expect(read).toBeGreaterThan(0);
    expect(out).toEqual([]);
  });
});
