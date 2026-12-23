/**
 * VoiceInputBar, typing only for now (components.md §30): the field sends its text (to P-VoiceText);
 * "+" opens the add sheet. No mic until on-device speech is approved (Q15; owner 2026-12-14).
 * Strings come in translated. Promoted from WS8's `AddBar`.
 */
import { radii, touchTarget } from '@paisaroll/design-tokens';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Icon } from './Icon';
import { useOpener } from './returnFocus';
import { useTheme } from './theme';
import { useFocusRing } from './useFocusRing';

export interface VoiceInputBarProps {
  /** Accessible name of the field. */
  label: string;
  /** "Type or say: 'Lunch 250'". */
  placeholder: string;
  /** Accessible name of "+". */
  addLabel: string;
  /** Trimmed, non-empty text. */
  onSubmitText: (text: string) => void;
  onAdd: () => void;
}

export function VoiceInputBar({
  label,
  placeholder,
  addLabel,
  onSubmitText,
  onAdd,
}: VoiceInputBarProps) {
  const { colors, scheme } = useTheme();
  const [text, setText] = useState('');
  const [focused, setFocused] = useState(false);
  const { focus, ring } = useFocusRing();
  const opener = useOpener(onAdd);
  return (
    <View style={styles.root}>
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder={placeholder}
        placeholderTextColor={colors['text.3']}
        accessibilityLabel={label}
        returnKeyType="done"
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onSubmitEditing={() => {
          if (!text.trim()) return;
          onSubmitText(text.trim());
          setText('');
        }}
        // Dark `tint` is `surface.raised` (components.md §30).
        style={[
          styles.input,
          {
            color: colors.ink,
            backgroundColor: scheme === 'dark' ? colors.tint : colors.bg,
            borderColor: focused ? colors.primary : colors['border.control'],
            borderWidth: focused ? 2 : 1,
          },
        ]}
        testID="add-bar-input"
      />
      <Pressable
        {...focus}
        {...opener.props}
        accessibilityRole="button"
        accessibilityLabel={addLabel}
        style={({ pressed }) => [
          styles.add,
          { backgroundColor: colors.primary, opacity: pressed ? 0.8 : 1 },
          ring,
        ]}
        testID="add-button"
      >
        <Icon name="add" color="onPrimary" />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: {
    flex: 1,
    minHeight: touchTarget + 8,
    borderRadius: radii.pill,
    paddingHorizontal: 20,
    fontSize: 16,
  },
  add: {
    width: touchTarget + 8,
    height: touchTarget + 8,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
