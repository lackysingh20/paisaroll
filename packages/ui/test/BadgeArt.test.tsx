import { screen } from '@testing-library/react-native';

import { BADGE_ART, BadgeArt, type BadgeArtName } from '../src';
import { drawn, writing } from './art';
import { renderThemed } from './utils';

const HIDDEN = { includeHiddenElements: true };
const NAMES = Object.keys(BADGE_ART) as BadgeArtName[];

/** The shapes, without their colours. */
const shapes = () =>
  JSON.stringify(
    drawn().map(({ type, props: { d, x, y, cx, cy, r } }) => [type, d, x, y, cx, cy, r]),
  );
const colours = () => JSON.stringify(drawn().map(({ props: { fill, stroke } }) => [fill, stroke]));

// art-direction.md §4.4 (A12); components.md §26.
describe('BadgeArt', () => {
  it.each(NAMES)('%s has no number, letter or currency sign, earned or locked', async (badge) => {
    const view = await renderThemed(<BadgeArt badge={badge} earned size={96} />);
    expect(writing()).toEqual([]);
    await view.unmount();
    await renderThemed(<BadgeArt badge={badge} earned={false} size={96} />);
    expect(writing()).toEqual([]);
  });

  it.each(['light', 'dark'] as const)(
    'locked is the same drawing in grey with a lock, %s',
    async (scheme) => {
      for (const badge of NAMES) {
        const view = await renderThemed(<BadgeArt badge={badge} earned size={56} />, scheme);
        expect(screen.queryByTestId('badge-lock', HIDDEN)).toBeNull();
        expect(screen.getByTestId('badge-ring', HIDDEN)).toBeOnTheScreen();
        const earned = colours();
        await view.unmount();
        const locked = await renderThemed(
          <BadgeArt badge={badge} earned={false} size={56} />,
          scheme,
        );
        expect(screen.getByTestId('badge-lock', HIDDEN)).toBeOnTheScreen();
        expect(screen.queryByTestId('badge-ring', HIDDEN)).toBeNull();
        expect(colours()).not.toBe(earned);
        await locked.unmount();
      }
    },
  );

  it('each badge has its own drawing', async () => {
    const seen = new Set<string>();
    for (const badge of NAMES) {
      const view = await renderThemed(<BadgeArt badge={badge} earned size={56} />);
      seen.add(shapes());
      await view.unmount();
    }
    expect(NAMES).toHaveLength(6);
    expect(seen.size).toBe(6);
  });

  it('the 7-day streak is seven dots', async () => {
    await renderThemed(<BadgeArt badge="streak_7" earned size={56} />);
    expect(screen.getAllByTestId('badge-dot', HIDDEN)).toHaveLength(7);
  });
});
