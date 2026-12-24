/** Test-only: the snapshot of every screen, in two halves so that Jest runs them side by side. */
import { screen } from '@testing-library/react-native';
import type { ColorScheme } from '@paisaroll/design-tokens';
import { createMMKV } from 'react-native-mmkv';

import { enlarge } from '@/core/testing/largest-text';

import { endEveryScreen, everyScreen, show, startEveryScreen } from './every-screen';
import { screenTree } from './screen-tree';

/** 100%, and the largest text of the two platforms (iOS's). */
const SIZES = [1, 3.12] as const;
const NAMES = { 1: '100%', 3.12: 'largest text' } as const;

export function snapshotScreens(half: 0 | 1, setScheme: (scheme: ColorScheme) => void) {
  it.each(everyScreen.filter((_, i) => i % 2 === half))('%s', async (_, s) => {
    let first: string | null = null;
    const parts: string[] = [];
    for (const scheme of ['light', 'dark'] as const)
      for (const size of SIZES) {
        setScheme(scheme);
        const putBack = enlarge(size);
        // P-LevelUp and P-FirstSpend show once for each account.
        createMMKV({ id: 'paisaroll.home' }).clearAll();
        await startEveryScreen();
        try {
          await show(s);
          const tree = screenTree();
          first ??= tree;
          // Most screens say the same in all four, so a line that differs stands out.
          parts.push(
            `${scheme}, ${NAMES[size]}:${tree === first && parts.length ? ' the same' : `\n${tree}`}`,
          );
          await screen.unmount();
        } finally {
          await endEveryScreen();
          putBack();
        }
      }
    expect(`\n${parts.join('\n\n')}\n`).toMatchSnapshot();
  });
}
