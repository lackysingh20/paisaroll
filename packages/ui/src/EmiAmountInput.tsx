/**
 * EmiAmountInput: AmountInput, EMI variant (components.md §4; Journeys p.5): label, a box you can type in, a slider
 * that can be tapped or dragged (WCAG 2.5.7), and the minimum and maximum printed under the track.
 * Rupees or percent. The box is the main accessible input; the error shows once the box is left.
 * Promoted from WS8's EMI folder (`SliderField`); `testID` also names the box (`-box`), its frame
 * (`-field`) and the slider (`-slider`).
 */
import { radii, typeScale } from '@paisaroll/design-tokens';
import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { FieldErrorBorder, FieldErrorMessage } from './FieldError';
import { fontFor } from './fonts';
import { Icon } from './Icon';
import { Slider } from './Slider';
import { spokenMoney } from './spokenMoney';
import { Text } from './Text';
import { useTheme } from './theme';
import { useAnnounce } from './useAnnounce';

export interface EmiAmountInputProps {
  label: string;
  /** "₹" before the box's text, or nothing. */
  prefix?: string;
  /** "%" after the box's text, or nothing. */
  suffix?: string;
  text: string;
  onChangeText: (text: string) => void;
  keyboardType: 'number-pad' | 'decimal-pad';
  /** The box's accessible name with the value in words. */
  boxA11y: string;
  steps: number;
  index: number;
  onSlide: (index: number) => void;
  sliderA11y: string;
  /** The value in words, read by the slider. */
  valueText: string;
  minLabel: string;
  maxLabel: string;
  rangeA11y: string;
  error: string | null;
  testID: string;
}

export function EmiAmountInput(props: EmiAmountInputProps) {
  const { colors, scheme } = useTheme();
  const [focused, setFocused] = useState(false);
  const [left, setLeft] = useState(false);
  const shownError = left && !focused ? props.error : null;
  useAnnounce(shownError);
  const border = shownError
    ? { borderColor: colors.error, borderWidth: 2 }
    : focused
      ? { borderColor: colors.primary, borderWidth: 2 }
      : { borderColor: colors['border.control'], borderWidth: 1 };
  const amountFont = {
    color: colors.ink,
    fontSize: typeScale.amountM.fontSize,
    ...fontFor(typeScale.amountM.fontWeight),
  };

  const hint = shownError ?? undefined;

  return (
    <View style={styles.root}>
      <Text variant="subhead">{props.label}</Text>
      <View
        testID={`${props.testID}-field`}
        style={[
          styles.box,
          border,
          { backgroundColor: scheme === 'dark' ? colors['surface.cool'] : colors.bg },
        ]}
      >
        {shownError ? <FieldErrorBorder /> : null}
        {props.prefix ? (
          <Text variant="amountM" color="text.2" accessible={false} importantForAccessibility="no">
            {props.prefix}
          </Text>
        ) : null}
        <TextInput
          testID={`${props.testID}-box`}
          value={props.text}
          onChangeText={props.onChangeText}
          keyboardType={props.keyboardType}
          inputMode={props.keyboardType === 'decimal-pad' ? 'decimal' : 'numeric'}
          accessibilityLabel={props.boxA11y}
          accessibilityHint={hint === undefined ? undefined : spokenMoney(hint)}
          aria-invalid={shownError ? true : undefined}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false);
            setLeft(true);
          }}
          style={[styles.input, amountFont]}
        />
        {props.suffix ? (
          <Text variant="amountM" color="text.2" accessible={false} importantForAccessibility="no">
            {props.suffix}
          </Text>
        ) : null}
      </View>
      <Slider
        steps={props.steps}
        index={props.index}
        onChange={(i) => {
          setLeft(true);
          props.onSlide(i);
        }}
        accessibilityLabel={props.sliderA11y}
        valueText={props.valueText}
        testID={`${props.testID}-slider`}
      />
      <View style={styles.range} accessible accessibilityLabel={props.rangeA11y}>
        <Text variant="footnote" color="text.3">
          {props.minLabel}
        </Text>
        <Text variant="footnote" color="text.3">
          {props.maxLabel}
        </Text>
      </View>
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
  root: { gap: 8 },
  box: {
    minHeight: 56,
    borderRadius: radii.lg,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  input: { flex: 1, paddingVertical: 12, fontVariant: ['tabular-nums'] },
  range: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    columnGap: 8,
  },
  message: { flexDirection: 'row', gap: 4, alignItems: 'flex-start' },
  flex: { flex: 1 },
});
