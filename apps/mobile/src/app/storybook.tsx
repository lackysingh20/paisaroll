import { Redirect } from 'expo-router';
import type { ComponentType } from 'react';

/**
 * Storybook on the phone (M2 step 15, gate G1; ADR 0310), only in a build started with
 * EXPO_PUBLIC_STORYBOOK_ENABLED=true (`pnpm storybook`, then open /storybook). Any other build
 * leaves for the app: metro.config.js empties .rnstorybook there.
 */
const StorybookUI: ComponentType | null =
  process.env.EXPO_PUBLIC_STORYBOOK_ENABLED === 'true'
    ? // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded only in a Storybook build
      require('../../.rnstorybook').default
    : null;

export default function StorybookRoute() {
  return StorybookUI ? <StorybookUI /> : <Redirect href="/" />;
}
