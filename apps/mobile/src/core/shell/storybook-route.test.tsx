import { screen, waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { resetLaunchForTests } from '@/features/home/launch';
import { markIntroSeen } from '@/features/intro/model/introSeen';

// The app's tsconfig has no Node types; Jest runs on Node, so these few are declared here.
declare function require(id: 'node:fs'): { existsSync(path: string): boolean };
declare function require(id: 'node:path'): { join(...parts: string[]): string };
declare function require(id: '../../../.rnstorybook/main'): { default: { stories: string[] } };
declare const __dirname: string;
const { existsSync } = require('node:fs');
const { join } = require('node:path');

const APP = './src/app';

// M2 step 15 (gate G1), ADR 0310: Storybook on the phone, only in a Storybook build.
describe('Storybook', () => {
  it('without EXPO_PUBLIC_STORYBOOK_ENABLED, /storybook leaves for the app', async () => {
    expect(process.env.EXPO_PUBLIC_STORYBOOK_ENABLED).toBeUndefined();
    resetLaunchForTests();
    markIntroSeen();
    await renderRouter(APP, { initialUrl: '/storybook' });
    await waitFor(() => expect(screen).toHavePathname('/welcome'));
  });

  it("reads packages/ui's stories, components and hero screens", () => {
    const { stories } = require('../../../.rnstorybook/main').default;
    const configDir = join(__dirname, '../../../.rnstorybook');
    const uiStories = join(__dirname, '../../../../../packages/ui/stories');
    expect(existsSync(uiStories)).toBe(true);
    expect(stories.some((glob) => join(configDir, glob).startsWith(`${uiStories}/`))).toBe(true);
  });
});
