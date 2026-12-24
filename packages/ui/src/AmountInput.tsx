/**
 * AmountInput, keypad variant (components.md §4): label above, "₹" + the value formatted as you
 * type (₹1,00,000), numeric keypad, no prefilled amount. The value is read as words. The caller
 * decides when to show an error (when the field is left or Save is pressed). Promoted from WS8's
 * `AmountField`.
 */
import { radii, touchTarget, typeScale } from '@paisaroll/design-tokens';
import { amountToWords, formatInr, paise } from '@paisaroll/engine';
import { useState, type Ref } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { FieldErrorBorder, FieldErrorMessage } from './FieldError';
import { fontFor } from './fonts';
import { Icon } from './Icon';
import { spokenMoney } from './spokenMoney';
import { Text } from './Text';
import type { FieldRef } from './TextField';
import { useTheme } from './theme';
import { useAnnounce } from './useAnnounce';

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
  /** Enter on an external keyboard, or ✓ on Android's: for a form's last box only. */
  onSubmitEditing?: () => void;
  autoFocus?: boolean;
  /**
   * For a list row (P-VoiceText): a 48-high box alone. The label is only spoken, and the row shows the
   * error or helper under itself.
   */
  compact?: boolean;
  /** To move focus here when a submit fails (accessibility.md §3.4). */
  ref?: Ref<FieldRef>;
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
  onSubmitEditing,
  autoFocus,
  compact,
  ref,
  testID,
}: AmountInputProps) {
  const { colors, scheme } = useTheme();
  const [focused, setFocused] = useState(false);
  useAnnounce(compact ? null : error);
  const shown = value === null ? '' : formatInr(paise(value)).replace('₹', '');
  const size = compact ? 'amountM' : 'amountL';
  const words = value === null ? '' : amountToWords(paise(value));
  const hint = error ?? helper;

  return (
    <View style={styles.root}>
      {compact ? null : <Text variant="subhead">{label}</Text>}
      <View
        testID={testID ? `${testID}-box` : undefined}
        style={[
          styles.box,
          compact && styles.compact,
          {
            backgroundColor: scheme === 'dark' ? colors['surface.cool'] : colors.bg,
            borderColor: error ? colors.error : focused ? colors.primary : colors['border.control'],
            borderWidth: error || focused ? 2 : 1,
          },
        ]}
      >
        {error ? <FieldErrorBorder /> : null}
        <Text variant={size} color="text.2" accessible={false} importantForAccessibility="no">
          ₹
        </Text>
        <TextInput
          ref={ref}
          testID={testID}
          value={shown}
          onChangeText={(text) => onChange(digitsToPaise(text))}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false);
            onBlur?.();
          }}
          onSubmitEditing={onSubmitEditing}
          autoFocus={autoFocus}
          keyboardType="number-pad"
          inputMode="numeric"
          accessibilityLabel={words ? a11yLabel(label, words) : label}
          accessibilityHint={hint === undefined ? undefined : spokenMoney(hint)}
          aria-invalid={error ? true : undefined}
          style={[
            styles.input,
            {
              color: colors.ink,
              fontSize: typeScale[size].fontSize,
              ...fontFor(typeScale[size].fontWeight),
            },
          ]}
        />
      </View>
      {compact ? null : error ? (
        <FieldErrorMessage style={styles.message}>
          <Icon
            name="error"
            size={16}
            color="error"
            testID={testID ? `${testID}-error-icon` : undefined}
          />
          <Text
            variant="footnote"
            color="error"
            accessibilityLiveRegion="polite"
            style={styles.flex}
          >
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
  compact: { minHeight: touchTarget, borderRadius: radii.md, paddingHorizontal: 12, gap: 4 },
  message: { flexDirection: 'row', gap: 4, alignItems: 'flex-start' },
  flex: { flex: 1 },
  input: { flex: 1, minWidth: 0, paddingVertical: 12, fontVariant: ['tabular-nums'] },
});
