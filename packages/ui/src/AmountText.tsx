import type { AmountStyleName } from '@paisaroll/design-tokens';
import { amountToWords, formatInr, type Paise } from '@paisaroll/engine';

import { Text, type TextProps } from './Text';

export interface AmountTextProps extends Omit<
  TextProps,
  'variant' | 'children' | 'accessibilityLabel' | 'aria-label'
> {
  /** Integer paise (CLAUDE.md product rule 4). */
  paise: Paise;
  variant?: AmountStyleName;
}

/**
 * An amount: the engine's INR formatter on screen ("₹1,00,000"), in tabular figures, read aloud
 * in words ("one lakh rupees"). Never formats money itself and never truncates.
 */
export function AmountText({ paise, variant = 'amountM', ...rest }: AmountTextProps) {
  return (
    <Text {...rest} variant={variant} accessibilityLabel={amountToWords(paise)}>
      {formatInr(paise)}
    </Text>
  );
}
