import { disabledOpacity, radii, typeScale } from '@paisaroll/design-tokens';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { FieldErrorBorder, FieldErrorMessage } from './FieldError';
import { fontFor } from './fonts';
import { Text } from './Text';
import { useTheme } from './theme';
import { useAnnounce } from './useAnnounce';

export interface TextFieldProps extends Omit<TextInputProps, 'style' | 'placeholderTextColor'> {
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
          <Text variant="body" color="text.2" importantForAccessibility="no">
            {prefix}
          </Text>
        ) : null}
        <TextInput
          {...input}
          testID={testID}
          editable={editable}
          accessibilityLabel={accessibleName}
          accessibilityHint={error ?? helper}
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
            variant === 'code' && styles.code,
          ]}
        />
      </View>
      {error ? (
        <FieldErrorMessage style={styles.message} accessibilityLiveRegion="polite">
          <SymbolView
            name={{ ios: 'exclamationmark.circle.fill', android: 'error' }}
            size={16}
            tintColor={colors.error}
            accessibilityElementsHidden
            importantForAccessibility="no"
          />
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
  input: { flex: 1, paddingVertical: 12 },
  code: { letterSpacing: 8, fontVariant: ['tabular-nums'] },
  message: { flexDirection: 'row', gap: 4, alignItems: 'flex-start' },
  flex: { flex: 1 },
});
