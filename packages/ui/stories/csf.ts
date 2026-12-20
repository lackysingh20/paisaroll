/**
 * The few Component Story Format fields these stories use, typed here so `packages/ui` needs no
 * Storybook dependency: the app's Storybook (`apps/mobile/.rnstorybook`) reads these files as CSF.
 * A story draws itself with `render`; `parameters.scheme` pins it to one theme (otherwise the
 * app's decorator shows it in light and dark, one above the other).
 */
import type { ColorScheme } from '@paisaroll/design-tokens';
import type { ReactElement } from 'react';

export interface StoryParameters {
  scheme?: ColorScheme;
}

export interface StoryMeta {
  title: string;
  component?: unknown;
  parameters?: StoryParameters;
}

export interface Story {
  name?: string;
  render: () => ReactElement;
  parameters?: StoryParameters;
}

/** Does nothing: a story's buttons have nowhere to go. */
export const noop = (): void => undefined;
