import { colors, radii } from '@paisaroll/design-tokens';
import { screen } from '@testing-library/react-native';

import { BADGE_ICONS, BadgeArt, type BadgeArtName } from '../src';
import { drawn, writing } from './art';
import { renderThemed } from './utils';

const HIDDEN = { includeHiddenElements: true };
const NAMES = Object.keys(BADGE_ICONS) as BadgeArtName[];
const paths = () => drawn().flatMap(({ props }) => (props.d ? [props.d] : []));
const tile = (badge: BadgeArtName) => screen.getByTestId(`badge-art-${badge}`, HIDDEN);

// direction-ac.md §2 rule 7 and §3.7.
describe('BadgeArt', () => {
  it.each(NAMES)('%s has no digit, letter or currency sign, earned or locked', async (badge) => {
    const view = await renderThemed(<BadgeArt badge={badge} earned size={56} />);
    expect(writing()).toEqual([]);
    await view.unmount();
    await renderThemed(<BadgeArt badge={badge} earned={false} size={56} />);
    expect(writing()).toEqual([]);
  });

  it('is a 56 rounded square with radius lg, hidden from screen readers', async () => {
    await renderThemed(<BadgeArt badge="streak_7" earned size={56} />);
    expect(screen.queryByTestId('badge-art-streak_7')).toBeNull();
    expect(tile('streak_7')).toHaveStyle({ width: 56, height: 56, borderRadius: radii.lg });
  });

  it.each(['light', 'dark'] as const)(
    'earned is tint, locked is neutral grey (owner, 2026-12-23), %s',
    async (s) => {
      const view = await renderThemed(<BadgeArt badge="a_grade" earned size={56} />, s);
      expect(tile('a_grade')).toHaveStyle({ backgroundColor: colors[s].tint });
      expect(screen.queryByTestId('badge-lock', HIDDEN)).toBeNull();
      await view.unmount();
      await renderThemed(<BadgeArt badge="a_grade" earned={false} size={56} />, s);
      // Owner approval, 2026-12-23 (owner question 2): a grey of its own, not the card surface.
      expect(tile('a_grade')).toHaveStyle({ backgroundColor: colors[s]['surface.neutral'] });
      expect(screen.getByTestId('badge-lock', HIDDEN)).toBeOnTheScreen();
    },
  );

  it('each earned badge has its own icon; every locked one is the same lock', async () => {
    const earned = new Set<string>();
    const locked = new Set<string>();
    for (const badge of NAMES) {
      const a = await renderThemed(<BadgeArt badge={badge} earned size={56} />);
      expect(paths()).toHaveLength(1);
      earned.add(String(paths()[0]));
      await a.unmount();
      const b = await renderThemed(<BadgeArt badge={badge} earned={false} size={56} />);
      expect(paths()).toHaveLength(1);
      locked.add(String(paths()[0]));
      await b.unmount();
    }
    expect(NAMES).toHaveLength(6);
    expect(earned.size).toBe(6);
    expect(locked.size).toBe(1);
    expect(earned).not.toContain([...locked][0]);
  });
});
