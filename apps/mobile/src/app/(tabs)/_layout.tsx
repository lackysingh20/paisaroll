import { colors } from '@paisaroll/design-tokens';
import { useTheme } from '@paisaroll/ui';
import { NativeTabs } from 'expo-router/native-tabs';
import { useTranslation } from 'react-i18next';
import { DynamicColorIOS, Platform } from 'react-native';

import { SHELL } from '@/core/strings';

/** Four tabs on the system tab bar (Liquid Glass on iOS 26). SF Symbols on iOS, Material Symbols on Android. */
export default function TabLayout() {
  const { t } = useTranslation(SHELL);
  const theme = useTheme();
  // Liquid Glass adapts on its own, so iOS needs a dynamic colour rather than a re-render.
  const tint =
    Platform.OS === 'ios'
      ? DynamicColorIOS({ light: colors.light.primary, dark: colors.dark.primary })
      : theme.colors.primary;

  return (
    // Labels always shown on Android, not only on the selected tab (components.md §15).
    <NativeTabs tintColor={tint} labelVisibilityMode="labeled">
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>{t('tabs.home')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'house', selected: 'house.fill' }} md="home" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="spends">
        <NativeTabs.Trigger.Label>{t('tabs.spends')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: 'list.bullet.rectangle', selected: 'list.bullet.rectangle.fill' }}
          md="receipt_long"
        />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="goals">
        <NativeTabs.Trigger.Label>{t('tabs.goals')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'flag', selected: 'flag.fill' }} md="flag" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="you">
        <NativeTabs.Trigger.Label>{t('tabs.you')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: 'person.crop.circle', selected: 'person.crop.circle.fill' }}
          md="account_circle"
        />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
