/**
 * Interim art until the commissioned art arrives (conflict-log 97): which picture goes where.
 * PROPOSED: every choice except the identity objects, which the owner named. What was picked and why:
 * docs/design/interim-art.md; credits: assets/art/credits.json. `<name>.webp` also has `@2x` and `@3x`.
 */
import type { IdentityKey } from '@paisaroll/engine';
import type { ArtImageProps } from '@paisaroll/ui';

import type { components } from '@/core/api';

type Schemas = components['schemas'];
export type ArtSource = ArtImageProps['source'];

/** Every file works on both themes: the 3D objects stand on a disc, the town has its own background. */
const both = (file: ArtSource['light']): ArtSource => ({ light: file, dark: file });

const bell: ArtSource = both(require('../../../assets/art/bell.webp'));
const star: ArtSource = both(require('../../../assets/art/star.webp'));

/** Empty states (art-direction.md A5), plus the coin history. */
export const emptyArt = {
  spends: both(require('../../../assets/art/spiral-notepad.webp')),
  goals: both(require('../../../assets/art/bullseye.webp')),
  insights: both(require('../../../assets/art/magnifying-glass-tilted-left.webp')),
  bills: bell,
  badges: both(require('../../../assets/art/sports-medal.webp')),
  statement: both(require('../../../assets/art/open-file-folder.webp')),
  coins: star,
  offline: both(require('../../../assets/art/cloud.webp')),
  error: both(require('../../../assets/art/toolbox.webp')),
} satisfies Record<string, ArtSource>;

export const goalArt: Record<Schemas['GoalTile'], ArtSource> = {
  emergency_fund: both(require('../../../assets/art/ring-buoy.webp')),
  new_phone: both(require('../../../assets/art/mobile-phone.webp')),
  trip: both(require('../../../assets/art/luggage.webp')),
  bike: both(require('../../../assets/art/motor-scooter.webp')),
  wedding: both(require('../../../assets/art/bouquet.webp')),
  education: both(require('../../../assets/art/books.webp')),
  other: both(require('../../../assets/art/wrapped-gift.webp')),
};

/** art-direction.md §3.4's concepts as one object each. */
export const identityArt: Record<IdentityKey, ArtSource> = {
  rookie: both(require('../../../assets/art/backpack.webp')),
  grinder: both(require('../../../assets/art/brick.webp')),
  strategist: both(require('../../../assets/art/world-map.webp')),
  money_master: both(require('../../../assets/art/potted-plant.webp')),
  high_roller: both(require('../../../assets/art/mountain.webp')),
};

/** P-CheckIn's story cards (interaction-pass.md CI1). */
export const checkinArt: Record<
  NonNullable<Schemas['Checkin']>['cards'][number]['kind'],
  ArtSource
> = {
  your_week: both(require('../../../assets/art/spiral-calendar.webp')),
  spending: both(require('../../../assets/art/shopping-bags.webp')),
  win: star,
  try_next: both(require('../../../assets/art/light-bulb.webp')),
  coming_up: bell,
};

/** P-MonthlyRead's story cards (interaction-pass.md MR1). */
export const monthlyReadArt: Record<Schemas['MonthlyRead']['cards'][number]['kind'], ArtSource> = {
  headline: both(require('../../../assets/art/seedling.webp')),
  numbers: both(require('../../../assets/art/bar-chart.webp')),
  report_card: both(require('../../../assets/art/clipboard.webp')),
  money_type: both(require('../../../assets/art/mirror.webp')),
  next_month: both(require('../../../assets/art/compass.webp')),
};

export const welcomeTown: ArtSource = both(require('../../../assets/art/welcome-town.webp'));
