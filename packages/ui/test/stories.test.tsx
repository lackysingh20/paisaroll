import type { ColorScheme } from '@paisaroll/design-tokens';
import { render, screen } from '@testing-library/react-native';

import { ThemeProvider } from '../src';
import type { Story, StoryMeta } from '../stories/csf';
import { BothThemes } from '../stories/themes';

// packages/ui has no Node types; Jest runs on Node, so these few are declared here.
declare function require(id: 'node:fs'): {
  readdirSync(path: string): string[];
  existsSync(path: string): boolean;
};
declare function require(id: 'node:path'): { join(...parts: string[]): string };
declare function require(id: string): Record<string, unknown>;
declare const __dirname: string;
const { existsSync, readdirSync } = require('node:fs');
const { join } = require('node:path');

const SRC = join(__dirname, '../src');
const STORIES = join(__dirname, '../stories');
const HEROES = join(STORIES, 'heroes');
const SCHEMES: ColorScheme[] = ['light', 'dark'];

/** Files in src that hold a component (theme.tsx is the provider the stories use). */
const components = readdirSync(SRC)
  .filter((f) => f.endsWith('.tsx') && f !== 'theme.tsx')
  .map((f) => f.replace(/\.tsx$/, ''));

function load(file: string): { meta: StoryMeta; stories: [string, Story][] } {
  const mod = require(file) as Record<string, unknown> & { default: StoryMeta };
  const stories = Object.entries(mod).filter(([name]) => name !== 'default') as [string, Story][];
  return { meta: mod.default, stories };
}

const storyFiles = (dir: string) =>
  readdirSync(dir)
    .filter((f) => f.endsWith('.stories.tsx'))
    .map((f) => join(dir, f));

// M2 step 15, gate G1; components.md rule 2: every component, light and dark.
describe('Storybook stories for packages/ui', () => {
  it.each(components)('%s has a stories file', (name) => {
    expect(existsSync(join(STORIES, `${name}.stories.tsx`))).toBe(true);
  });

  const all = [...storyFiles(STORIES), ...storyFiles(HEROES)].flatMap((file) => {
    const { meta, stories } = load(file);
    return stories.flatMap(([name, story]) =>
      SCHEMES.filter((s) => !story.parameters?.scheme || story.parameters.scheme === s).map(
        (scheme) => [`${meta.title} / ${name}`, scheme, story] as const,
      ),
    );
  });

  it.each(all)('%s renders in %s', async (_, scheme, story) => {
    await render(<ThemeProvider scheme={scheme}>{story.render()}</ThemeProvider>);
    expect(screen.toJSON()).not.toBeNull();
  });

  it('every stories file has a title under Components or Hero screens', () => {
    for (const file of storyFiles(STORIES))
      expect(load(file).meta.title).toMatch(/^Components\/\w+/);
    for (const file of storyFiles(HEROES))
      expect(load(file).meta.title).toMatch(/^Hero screens\/P-\w+/);
  });

  it('a component story shows both themes; the decorator draws each with its own background', async () => {
    await render(<BothThemes>{() => null}</BothThemes>);
    expect(screen.getByTestId('story-light')).toBeOnTheScreen();
    expect(screen.getByTestId('story-dark')).toBeOnTheScreen();
  });

  it('six hero screens (PROPOSED list), each as a Light and a Dark story', () => {
    const heroes = storyFiles(HEROES).map(load);
    expect(heroes.map((h) => h.meta.title).sort()).toEqual(
      [
        'Hero screens/P-Goals',
        'Hero screens/P-Home',
        'Hero screens/P-Quiz',
        'Hero screens/P-Reveal',
        'Hero screens/P-Spends',
        'Hero screens/P-Welcome',
      ].sort(),
    );
    for (const { stories } of heroes)
      expect(stories.map(([, s]) => s.parameters?.scheme).sort()).toEqual(['dark', 'light']);
  });
});
