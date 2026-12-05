import type { ColorScheme } from '@paisaroll/design-tokens';
import { render } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';
import type { ReactElement } from 'react';

import { ThemeProvider } from '../src';

export function renderThemed(ui: ReactElement, scheme: ColorScheme = 'light') {
  return render(<ThemeProvider scheme={scheme}>{ui}</ThemeProvider>);
}

/** Controls the Reduce Motion setting and lets a test flip it live. */
export function mockReduceMotion(initial: boolean) {
  let listener: ((value: boolean) => void) | undefined;
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(initial);
  jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation(((
    event: string,
    handler: (value: boolean) => void,
  ) => {
    if (event === 'reduceMotionChanged') listener = handler;
    return { remove: jest.fn() };
  }) as never);
  return {
    change(value: boolean) {
      listener?.(value);
    },
  };
}
