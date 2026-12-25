/**
 * The dark theme, past what `contrast.test.tsx` reads: icons and the outline of every control stand
 * out from what is behind them (3:1, WCAG 1.4.11; docs/design/accessibility.md §9), and so do words,
 * icons and outlines while the phone is offline and when nothing loads. A pressed row on a sheet
 * shows, though a sheet is `tint` in dark.
 */
import { colors, contrastRatio, minimumRatio } from '@paisaroll/design-tokens';
import { act, screen } from '@testing-library/react-native';
import * as Network from 'expo-network';
import { renderRouter } from 'expo-router/testing-library';
import { StyleSheet, type TextStyle, type ViewStyle } from 'react-native';

import { TransportError } from '@/core/api/errors';
import { platformFetch } from '@/core/api/platform-fetch';

import {
  endEveryScreen,
  type EveryScreen,
  everyScreen,
  show,
  startEveryScreen,
} from './testing/every-screen';
import { signOut } from './home/testing/signed-in-home';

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
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: () => 'dark',
}));

const fetchMock = platformFetch as jest.Mock;
const dark = colors.dark;
type Node = NonNullable<typeof screen.root>;
type Style = TextStyle & ViewStyle;

const styleOf = (n: Node) => (StyleSheet.flatten(n.props.style as Style) ?? {}) as Style;
const isFill = (c: unknown): c is string => typeof c === 'string' && c !== 'transparent';
const covers = (s: Style) =>
  s.position === 'absolute' && [s.top, s.right, s.bottom, s.left].every((side) => side === 0);

/** What is too faint on the screen: `kind what: colour on colour`. */
function faint(): { out: string[]; read: number } {
  const out: string[] = [];
  let read = 0;
  const check = (kind: string, what: string, fg: string, bg: string, least: number) => {
    read++;
    if (contrastRatio(fg, bg) < least) out.push(`${kind} ${what}: ${fg} on ${bg}`);
  };
  const walk = (n: Node, under: string) => {
    const own = styleOf(n);
    // Disabled controls are drawn at part strength and are exempt (brand-and-tokens.md §3.6).
    if (typeof own.opacity === 'number' && own.opacity < 1) return;
    let bg = isFill(own.backgroundColor) ? own.backgroundColor : under;
    const what = String(n.props.testID ?? n.props.accessibilityLabel ?? n.type);
    const words = n.children.filter((c) => typeof c === 'string').join('');
    if (n.type === 'Text' && words.trim() && own.color) {
      const icon = own.fontFamily?.startsWith('MaterialSymbols');
      const size = icon ? 'nonText' : (own.fontSize ?? 0) >= 24 ? 'large' : 'normal';
      check(icon ? 'icon' : 'words', words, String(own.color), bg, minimumRatio[size]);
    }
    // An outline goes all the way round; a line under a row only divides, and isn't needed (§9).
    // A control filled to stand out needs no outline, and a card isn't a control.
    if (own.borderWidth && isFill(own.borderColor) && own.borderColor !== dark['border.subtle'])
      check('outline', what, own.borderColor, under, minimumRatio.nonText);
    for (const c of n.children) {
      if (typeof c === 'string') continue;
      walk(c, bg);
      // Drawn over the whole parent first, such as a segment's pill: the rest stands on it.
      const s = styleOf(c);
      if (covers(s) && isFill(s.backgroundColor) && (s.opacity ?? 1) === 1) bg = s.backgroundColor;
    }
  };
  if (screen.root) walk(screen.root, dark.bg);
  return { out: [...new Set(out)], read };
}
const passes = () => {
  const { out, read } = faint();
  expect(read).toBeGreaterThan(0);
  expect(out).toEqual([]);
};
const settle = () => act(async () => void jest.advanceTimersByTime(3_000));

beforeEach(startEveryScreen);
afterEach(endEveryScreen);

it.each(everyScreen)('%s, then offline', async (_, s) => {
  await show(s);
  passes();
  fetchMock.mockRejectedValue(new TransportError('network'));
  await act(async () =>
    (Network.addNetworkStateListener as jest.Mock).mock.calls.forEach(([told]) =>
      told({ isConnected: false, isInternetReachable: false }),
    ),
  );
  await settle();
  passes();
});

const loads = everyScreen.filter(
  (row): row is readonly [string, EveryScreen & { open: string }] =>
    typeof row[1].open === 'string',
);
it.each(loads)('%s, when nothing loads', async (_, s) => {
  if (s.signedOut) await signOut();
  fetchMock.mockImplementation(async () =>
    Response.json({ error: { code: 'internal', message: '' } }, { status: 500 }),
  );
  await renderRouter('./src/app', { initialUrl: s.open });
  await settle();
  passes();
});

it('P-AddSheet: a pressed row shows on the sheet', async () => {
  await show(everyScreen.find(([name]) => name === 'P-AddSheet')![1]);
  const row = screen.getByTestId('add-spend');
  const sheet = styleOf(screen.getByTestId('add-sheet')).backgroundColor;
  expect(styleOf(row).backgroundColor).toBe('transparent');
  await act(async () => {
    row.props.onResponderGrant({ persist: () => undefined, nativeEvent: {} });
    jest.advanceTimersByTime(200);
  });
  const pressed = styleOf(screen.getByTestId('add-spend')).backgroundColor;
  expect(pressed).not.toBe('transparent');
  expect(pressed).not.toBe(sheet);
});
