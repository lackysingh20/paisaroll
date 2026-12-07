import { fontFamily, type FontWeight } from '@paisaroll/design-tokens';
import { Platform, type TextStyle } from 'react-native';

/**
 * iOS reads the family from the font file, so each weight is addressed by its PostScript name.
 * Android gets one family with a face per weight (expo-font plugin `fontDefinitions` in app.json),
 * so fontWeight picks the face.
 */
const iosPostScriptNames: Record<FontWeight, string> = {
  400: 'PlusJakartaSans-Regular',
  500: 'PlusJakartaSans-Medium',
  600: 'PlusJakartaSans-SemiBold',
  700: 'PlusJakartaSans-Bold',
  800: 'PlusJakartaSans-ExtraBold',
};

export function fontFor(weight: FontWeight): TextStyle {
  if (Platform.OS === 'ios') return { fontFamily: iosPostScriptNames[weight] };
  return { fontFamily, fontWeight: String(weight) as TextStyle['fontWeight'] };
}
