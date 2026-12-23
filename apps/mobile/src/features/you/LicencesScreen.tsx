/**
 * Open-source licences (PRD §10.9, from P-Legal): every package the app ships, with its version and
 * licence; a row opens its licence text in place. The list is made at build time by
 * scripts/licences.mjs and bundled, so it works offline. Above it, the credits for outside art and
 * animation (conflict-log 97), from assets/art/credits.json; a row opens the source's page.
 */
import { haptic, Text, useTheme, useReflow, Pressable } from '@paisaroll/ui';
import { openBrowserAsync } from 'expo-web-browser';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import credits from '../../../assets/art/credits.json';
import licences from './data/licences.json';
import { YOU } from './strings';
import { NavRow, SectionHeader } from './ui/rows';
import { SubScreen } from './ui/SubScreen';

type Licence = (typeof licences)[number];

export function LicencesScreen() {
  const { t } = useTranslation(YOU);
  const [open, setOpen] = useState<string | null>(null);
  return (
    <SubScreen title={t('licences.title')} testID="licences-screen">
      {/* PROPOSED: first, because the package list is long. */}
      <SectionHeader title={t('licences.art')} />
      <View>
        {credits.map((c) => (
          <NavRow
            key={c.file}
            label={c.title}
            value={`${c.author} · ${c.licence}`}
            onPress={() => void openBrowserAsync(c.sourceUrl).catch(() => haptic('error'))}
            testID={`art-credit-${c.file}`}
          />
        ))}
      </View>
      <Text variant="body" color="text.2">
        {t('licences.intro')}
      </Text>
      <View>
        {licences.map((p) => {
          const key = `${p.name}@${p.version}`;
          return (
            <LicenceRow
              key={key}
              licence={p}
              expanded={open === key}
              onPress={() => setOpen(open === key ? null : key)}
            />
          );
        })}
      </View>
    </SubScreen>
  );
}

function LicenceRow({
  licence,
  expanded,
  onPress,
}: {
  licence: Licence;
  expanded: boolean;
  onPress: () => void;
}) {
  const { t } = useTranslation(YOU);
  const { colors } = useTheme();
  const reflow = useReflow();
  const testID = `licence-${licence.name}`;
  return (
    <View style={[styles.wrap, { borderBottomColor: colors['border.subtle'] }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${licence.name}, ${licence.version}, ${licence.licence}`}
        accessibilityState={{ expanded }}
        onPress={onPress}
        style={({ pressed }) => [styles.row, pressed ? { backgroundColor: colors.tint } : null]}
        testID={testID}
      >
        <Text variant="body" style={reflow.main}>
          {licence.name}
        </Text>
        <Text variant="footnote" color="text.2">
          {`${licence.version} · ${licence.licence}`}
        </Text>
      </Pressable>
      {expanded ? (
        <Text variant="footnote" color="text.2" selectable testID={`${testID}-text`}>
          {licence.text ?? t('licences.noText', { licence: licence.licence })}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { borderBottomWidth: StyleSheet.hairlineWidth, paddingBottom: 8 },
  row: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
});
