/**
 * AmountInput, keypad variant (components.md §4): label above, "₹" + the value formatted as you
 * type (₹1,00,000), numeric keypad, no prefilled amount. The value is read as words. The caller
 * decides when to show an error (when the field is left or Save is pressed). Promoted from WS8's
 * `AmountField`.
 */
import { radii, typeScale } from '@paisaroll/design-tokens';
import { amountToWords, formatInr, paise } from '@paisaroll/engine';
import { StyleSheet, TextInput, View } from 'react-native';

import { FieldErrorBorder, FieldErrorMessage } from './FieldError';
import { fontFor } from './fonts';
import { Text } from './Text';
import { useTheme } from './theme';

/** Up to ₹9,99,99,999: more than any amount the engine accepts. */
const MAX_DIGITS = 8;

/** Typed text to paise: digits only, whole rupees; null when empty. */
function digitsToPaise(text: string): number | null {
  const digits = text.replace(/\D/g, '').slice(0, MAX_DIGITS);
  return digits ? Number(digits) * 100 : null;
}

export interface AmountInputProps {
  label: string;
  helper?: string;
  /** Paise, or null while empty. */
  value: number | null;
  onChange: (paise: number | null) => void;
  /** Builds the spoken name from the label and the amount in words: "Amount, two hundred fifty rupees". */
  a11yLabel: (label: string, words: string) => string;
  error?: string | null;
  onBlur?: () => void;
  autoFocus?: boolean;
  testID?: string;
}

export function AmountInput({
  label,
  helper,
  value,
  onChange,
  a11yLabel,
  error,
  onBlur,
  autoFocus,
  testID,
}: AmountInputProps) {
  const { colors, scheme } = useTheme();
  const shown = value === null ? '' : formatInr(paise(value)).replace('₹', '');
  const words = value === null ? '' : amountToWords(paise(value));
  return (
    <View style={styles.root}>
      <Text variant="subhead">{label}</Text>
      <View
        testID={testID ? `${testID}-box` : undefined}
        style={[
          styles.box,
          {
            backgroundColor: scheme === 'dark' ? colors['surface.cool'] : colors.bg,
            borderColor: error ? colors.error : colors['border.control'],
            borderWidth: error ? 2 : 1,
          },
        ]}
      >
        {error ? <FieldErrorBorder /> : null}
        <Text variant="amountL" color="text.2" importantForAccessibility="no">
          ₹
        </Text>
        <TextInput
          testID={testID}
          value={shown}
          onChangeText={(text) => onChange(digitsToPaise(text))}
          onBlur={onBlur}
          autoFocus={autoFocus}
          keyboardType="number-pad"
          inputMode="numeric"
          accessibilityLabel={words ? a11yLabel(label, words) : label}
          accessibilityHint={error ?? helper}
          aria-invalid={error ? true : undefined}
          style={[
            styles.input,
            {
              color: colors.ink,
              fontSize: typeScale.amountL.fontSize,
              ...fontFor(typeScale.amountL.fontWeight),
            },
          ]}
        />
      </View>
      {error ? (
        <FieldErrorMessage>
          <Text variant="footnote" color="error" accessibilityLiveRegion="polite">
            {error}
          </Text>
        </FieldErrorMessage>
      ) : helper ? (
        <Text variant="footnote" color="text.3">
          {helper}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 8 },
  box: {
    minHeight: 64,
    borderRadius: radii.lg,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  input: { flex: 1, paddingVertical: 12, fontVariant: ['tabular-nums'] },
});
