/**
 * QuizAmountInput: AmountInput, quiz variant (components.md §4; plan D1): label above, a why-we-ask hint, an amount box
 * that opens the numeric keypad and formats as you type (₹1,00,000), a tappable slider, and the
 * "Not sure" chip (plus "None" / "Nothing yet" where a real ₹0 makes sense).
 * Untouched means empty: no default amount (plan §5.2). Validation shows when the field is left.
 * The caller passes the strings and the scale. Promoted from WS7's quiz folder; `testID` also names
 * the box (`-box`), its frame (`-field`), the slider (`-slider`) and the chips (`-chips`).
 */
import { radii, typeScale } from '@paisaroll/design-tokens';
import { amountToWords, formatInr, paise } from '@paisaroll/engine';
import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { ChipGroup } from './Chip';
import { FieldErrorBorder, FieldErrorMessage } from './FieldError';
import { fontFor } from './fonts';
import { Icon } from './Icon';
import { nearestIndex } from './nearestIndex';
import { Slider } from './Slider';
import { spokenMoney } from './spokenMoney';
import { Text } from './Text';
import { useTheme } from './theme';
import { useAnnounce } from './useAnnounce';

/** Ten digits is above every range (₹10 crore), so a long paste can't overflow. */
const MAX_DIGITS = 10;

/** An answered amount. "Not sure" is `unknown`, never ₹0 (product rule 2). */
export type QuizAmountValue =
  | { kind: 'amount'; paise: number }
  /** A chip such as "None" or "Nothing yet": a confirmed ₹0. */
  | { kind: 'none' }
  | { kind: 'unknown' };

/** The words the input shows or reads out; the caller translates them. */
export interface QuizAmountInputStrings {
  notSure: string;
  /** Appended to the label, e.g. "(optional)". */
  optional: string;
  /** The box's label with the amount in words, e.g. "Salary, fifty thousand rupees". */
  amountA11y: (label: string, amount: string) => string;
  sliderA11y: (label: string) => string;
}

export interface QuizAmountInputProps {
  label: string;
  helper?: string;
  optional?: boolean;
  value: QuizAmountValue | undefined;
  /** undefined: the box was emptied, the question is untouched again. */
  onChange: (value: QuizAmountValue | undefined) => void;
  /** Slider positions in rupees. */
  scale: readonly number[];
  strings: QuizAmountInputStrings;
  /** Adds a chip with this label that records a real ₹0. */
  zeroChipLabel?: string;
  /** The message for an out-of-range value; shown only after the field is left. */
  error?: string | null;
  /** Enter on a keyboard, for the last box of a form. */
  onSubmitEditing?: () => void;
  testID?: string;
}

type ChipValue = 'zero' | 'unknown';

const digitsOf = (a: QuizAmountValue | undefined): string => {
  if (a?.kind === 'amount') return formatInr(paise(a.paise)).replace('₹', '');
  if (a?.kind === 'none') return '0';
  return '';
};

export function QuizAmountInput({
  label,
  helper,
  optional,
  value,
  onChange,
  scale,
  strings,
  zeroChipLabel,
  error,
  onSubmitEditing,
  testID,
}: QuizAmountInputProps) {
  const { colors, scheme } = useTheme();
  const [focused, setFocused] = useState(false);
  const [left, setLeft] = useState(false);
  const shownError = left && !focused ? (error ?? null) : null;
  useAnnounce(shownError);

  const unknown = value?.kind === 'unknown';
  const rupees = value?.kind === 'amount' ? value.paise / 100 : value?.kind === 'none' ? 0 : null;
  const index = rupees === null ? null : nearestIndex(scale, rupees);
  const words =
    rupees === null
      ? unknown
        ? strings.notSure
        : ''
      : amountToWords(paise(Math.round(rupees * 100)));
  const fullLabel = optional ? `${label} ${strings.optional}` : label;

  const chipOptions = [
    ...(zeroChipLabel ? [{ value: 'zero' as const, label: zeroChipLabel }] : []),
    { value: 'unknown' as const, label: strings.notSure },
  ];
  const chipValue: ChipValue | null = unknown ? 'unknown' : value?.kind === 'none' ? 'zero' : null;

  function onType(text: string) {
    const digits = text.replace(/\D/g, '').slice(0, MAX_DIGITS);
    if (!digits) {
      onChange(undefined);
      return;
    }
    // Typed values stay exact; only the thumb snaps to the nearest step (PRD §4.13 AC2).
    onChange({ kind: 'amount', paise: Number(digits) * 100 });
  }

  const border = shownError
    ? { borderColor: colors.error, borderWidth: 2 }
    : focused
      ? { borderColor: colors.primary, borderWidth: 2 }
      : { borderColor: colors['border.control'], borderWidth: 1 };

  const hint = shownError ?? undefined;

  return (
    <View style={styles.root} testID={testID}>
      <View style={styles.text}>
        <Text variant="headline">
          {label}
          {optional ? (
            <Text variant="headline" color="text.2">{` ${strings.optional}`}</Text>
          ) : null}
        </Text>
        {helper ? (
          <Text variant="footnote" color="text.3">
            {helper}
          </Text>
        ) : null}
      </View>
      <View
        testID={testID ? `${testID}-field` : undefined}
        style={[
          styles.box,
          border,
          { backgroundColor: scheme === 'dark' ? colors['surface.cool'] : colors.bg },
        ]}
      >
        {shownError ? <FieldErrorBorder /> : null}
        <Text variant="amountM" color="text.2" accessible={false} importantForAccessibility="no">
          ₹
        </Text>
        <TextInput
          testID={testID ? `${testID}-box` : undefined}
          value={digitsOf(value)}
          onChangeText={onType}
          onSubmitEditing={onSubmitEditing}
          keyboardType="number-pad"
          inputMode="numeric"
          // The box reads "Not sure" while that chip is chosen (components.md §4).
          placeholder={unknown ? strings.notSure : undefined}
          placeholderTextColor={colors['text.3']}
          accessibilityLabel={words ? strings.amountA11y(fullLabel, words) : fullLabel}
          accessibilityHint={hint === undefined ? undefined : spokenMoney(hint)}
          aria-invalid={shownError ? true : undefined}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false);
            setLeft(true);
          }}
          style={[
            styles.input,
            {
              color: colors.ink,
              fontSize: typeScale.amountM.fontSize,
              ...fontFor(typeScale.amountM.fontWeight),
            },
          ]}
        />
      </View>
      <Slider
        steps={scale.length}
        index={index}
        dimmed={unknown}
        onChange={(i) => {
          setLeft(true);
          onChange({ kind: 'amount', paise: scale[i]! * 100 });
        }}
        accessibilityLabel={strings.sliderA11y(fullLabel)}
        valueText={words}
        testID={testID ? `${testID}-slider` : undefined}
      />
      <ChipGroup<ChipValue>
        label={fullLabel}
        options={chipOptions}
        value={chipValue}
        testID={testID ? `${testID}-chips` : undefined}
        onChange={(v) => onChange(v === 'unknown' ? { kind: 'unknown' } : { kind: 'none' })}
      />
      {shownError ? (
        <FieldErrorMessage style={styles.message} accessibilityLiveRegion="polite">
          <Icon name="error" size={16} color="error" />
          <Text variant="footnote" color="error" style={styles.flex}>
            {shownError}
          </Text>
        </FieldErrorMessage>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 12 },
  text: { gap: 4 },
  box: {
    minHeight: 56,
    borderRadius: radii.lg,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  input: { flex: 1, paddingVertical: 12, fontVariant: ['tabular-nums'] },
  message: { flexDirection: 'row', gap: 4, alignItems: 'flex-start' },
  flex: { flex: 1 },
});
