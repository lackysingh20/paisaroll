import { disabledOpacity, radii, touchTarget, typeScale } from '@paisaroll/design-tokens';
import { useState, type ComponentRef, type Ref } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { FieldErrorBorder, FieldErrorMessage } from './FieldError';
import { fontFor } from './fonts';
import { Icon } from './Icon';
import { spokenMoney } from './spokenMoney';
import { Text } from './Text';
import { useTheme } from './theme';
import { useAnnounce } from './useAnnounce';

/** What a form keeps to move focus to a field. */
export type FieldRef = ComponentRef<typeof TextInput>;

export interface TextFieldProps extends Omit<
  TextInputProps,
  'style' | 'placeholderTextColor' | 'ref'
> {
  /** Always visible, above the field. Never replaced by a placeholder. */
  label: string;
  /** Shown after the label for optional fields, e.g. "(optional)". Passed in so it is translated. */
  optionalText?: string;
  /** Fixed text before the input, e.g. "+91". */
  prefix?: string;
  helper?: string;
  /** Says how to fix the problem. Set it on blur or submit, never per keystroke. */
  error?: string;
  /** `code`: large, widely spaced tabular digits for one-time codes. */
  variant?: 'text' | 'code';
  /** To move focus here when a submit fails (accessibility.md §3.4). */
  ref?: Ref<FieldRef>;
}

const FIELD_HEIGHT = 56;

/** Labelled text input (components.md §6). */
export function TextField({
  label,
  optionalText,
  prefix,
  helper,
  error,
  variant = 'text',
  onFocus,
  onBlur,
  editable,
  testID,
  ...input
}: TextFieldProps) {
  const { colors, scheme } = useTheme();
  const [focused, setFocused] = useState(false);
  const fill = scheme === 'dark' ? colors['surface.cool'] : colors.bg;
  const border = error
    ? { borderColor: colors.error, borderWidth: 2 }
    : focused
      ? { borderColor: colors.primary, borderWidth: 2 }
      : { borderColor: colors['border.control'], borderWidth: 1 };
  const type = variant === 'code' ? typeScale.amountM : typeScale.body;
  const accessibleName = optionalText ? `${label} ${optionalText}` : label;
  useAnnounce(error);

  const hint = error ?? helper;

  return (
    <View style={styles.root}>
      <Text variant="subhead">
        {label}
        {optionalText ? <Text variant="subhead" color="text.2">{` ${optionalText}`}</Text> : null}
      </Text>
      <View
        style={[
          styles.field,
          border,
          { backgroundColor: fill },
          editable === false && styles.readOnly,
        ]}
      >
        {error ? <FieldErrorBorder /> : null}
        {prefix ? (
          <Text variant="body" color="text.2">
            {prefix}
          </Text>
        ) : null}
        <TextInput
          {...input}
          testID={testID}
          editable={editable}
          accessibilityLabel={accessibleName}
          accessibilityHint={hint === undefined ? undefined : spokenMoney(hint)}
          aria-invalid={error ? true : undefined}
          placeholderTextColor={colors['text.3']}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[
            styles.input,
            {
              color: colors.ink,
              fontSize: type.fontSize,
              ...fontFor(type.fontWeight),
            },
            input.multiline && styles.multiline,
            variant === 'code' && styles.code,
          ]}
        />
      </View>
      {error ? (
        <FieldErrorMessage
          style={styles.message}
          accessibilityLiveRegion="polite"
          testID={testID ? `${testID}-error` : undefined}
        >
          <Icon name="error" size={16} color="error" />
          <Text variant="footnote" color="error" style={styles.flex}>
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
  field: {
    minHeight: FIELD_HEIGHT,
    borderRadius: radii.lg,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  readOnly: { opacity: disabledOpacity },
  // The field is higher; this is the part of it that takes a tap (accessibility.md §8).
  input: { flex: 1, minHeight: touchTarget, paddingVertical: 12 },
  // Android starts a longer message at the top, so its room is shared above and below.
  multiline: { paddingVertical: 14 },
  code: { letterSpacing: 8, fontVariant: ['tabular-nums'] },
  message: { flexDirection: 'row', gap: 4, alignItems: 'flex-start' },
  flex: { flex: 1 },
});
