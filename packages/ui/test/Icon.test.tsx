import { colors, darkPalette } from '@paisaroll/design-tokens';
import { CATEGORY_IDS } from '@paisaroll/engine';
import { screen } from '@testing-library/react-native';
import { Platform } from 'react-native';

import { categoryIcons, Icon, IconTile, type IconName } from '../src';
import { iconGlyphs } from '../src/iconGlyphs';
import { renderThemed } from './utils';

// packages/ui has no Node types; Jest runs on Node, so this one is declared here.
declare function require(id: 'node:fs'): { readFileSync(path: string): Uint8Array };
declare const __dirname: string;
const { readFileSync } = require('node:fs');

const HIDDEN = { includeHiddenElements: true };
const glyph = (name: IconName) => String.fromCodePoint(iconGlyphs[name]);

/** The code points a font file draws, from its format 4 `cmap` table. */
function codePointsOf(file: string): Set<number> {
  const bytes = readFileSync(`${__dirname}/../../../apps/mobile/assets/fonts/${file}`);
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const found = new Set<number>();
  for (let t = 0; t < v.getUint16(4); t++) {
    const record = 12 + t * 16;
    if (v.getUint32(record) !== 0x636d6170) continue; // 'cmap'
    const cmap = v.getUint32(record + 8);
    for (let i = 0; i < v.getUint16(cmap + 2); i++) {
      const sub = cmap + v.getUint32(cmap + 4 + i * 8 + 4);
      if (v.getUint16(sub) !== 4) continue;
      const segX2 = v.getUint16(sub + 6);
      for (let s = 0; s < segX2; s += 2) {
        const end = v.getUint16(sub + 14 + s);
        const start = v.getUint16(sub + 16 + segX2 + s);
        for (let c = start; c <= end && c !== 0xffff; c++) found.add(c);
      }
    }
  }
  return found;
}

describe('Icon (brand-and-tokens.md §7)', () => {
  const os = Platform.OS;
  afterEach(() => {
    Platform.OS = os;
  });

  it.each(['ios', 'android'] as const)(
    'draws the Material Symbols Rounded glyph at 24 in ink, hidden from screen readers (%s)',
    async (platform) => {
      Platform.OS = platform;
      await renderThemed(<Icon name="grocery" testID="icon" />);
      expect(screen.queryByTestId('icon')).toBeNull();
      const icon = screen.getByTestId('icon', HIDDEN);
      expect(icon).toHaveTextContent(glyph('grocery'));
      expect(icon).toHaveStyle({
        fontFamily: 'MaterialSymbolsRounded',
        fontSize: 24,
        lineHeight: 24,
        color: colors.light.ink,
      });
    },
  );

  it('takes a size, a colour token and the filled style', async () => {
    await renderThemed(<Icon name="lock" size={16} color="text.3" filled testID="icon" />, 'dark');
    const icon = screen.getByTestId('icon', HIDDEN);
    expect(icon).toHaveTextContent(glyph('lock'));
    expect(icon).toHaveStyle({
      fontFamily: 'MaterialSymbolsRoundedFilled',
      fontSize: 16,
      color: colors.dark['text.3'],
    });
  });

  it('is an image with a name when it has a label', async () => {
    await renderThemed(<Icon name="lock" accessibilityLabel="Locked" />);
    expect(screen.getByRole('image', { name: 'Locked' })).toBeOnTheScreen();
  });

  it.each(['MaterialSymbolsRounded.ttf', 'MaterialSymbolsRoundedFilled.ttf'])(
    '%s holds every icon in the map, and nothing else',
    (file) => {
      expect([...codePointsOf(file)].sort()).toEqual(Object.values(iconGlyphs).sort());
    },
  );
});

describe('IconTile (brand-and-tokens.md §7, "Icon tiles")', () => {
  it.each([
    ['light', colors.light.tint, colors.light.primary],
    ['dark', darkPalette['surface.raised'], colors.dark.primary],
  ] as const)('is 40 × 40, md radius, with a primary icon (%s)', async (scheme, fill, icon) => {
    await renderThemed(<IconTile name="home" testID="tile" />, scheme);
    expect(screen.getByTestId('tile', HIDDEN)).toHaveStyle({
      width: 40,
      height: 40,
      borderRadius: 12,
      backgroundColor: fill,
    });
    expect(screen.getByText(glyph('home'), HIDDEN)).toHaveStyle({ color: icon });
  });
});

describe('categoryIcons (categories.md §2)', () => {
  it('has the documented icon for each of the 11 categories', () => {
    expect(Object.keys(categoryIcons).sort()).toEqual([...CATEGORY_IDS].sort());
    expect(categoryIcons).toEqual({
      food: 'grocery',
      eating_out: 'restaurant',
      travel: 'directions_bus',
      shopping: 'shopping_bag',
      bills: 'receipt_long',
      rent: 'home',
      family: 'family_restroom',
      emis: 'event_repeat',
      health: 'medical_services',
      fun: 'celebration',
      other: 'more_horiz',
    });
  });
});
