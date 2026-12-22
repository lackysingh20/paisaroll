import type { CategoryId } from '@paisaroll/engine';

import type { IconName } from './Icon';

/** One icon per category, the same everywhere (categories.md §2). Always shown with its label. */
export const categoryIcons: Record<CategoryId, IconName> = {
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
};
