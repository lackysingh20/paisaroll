/**
 * Open-source licences (PRD §10.9, from P-Legal): every package the app ships, with its version and
 * licence; a row opens its licence text in place. The list is made at build time by
 * scripts/licences.mjs and bundled, so it works offline.
 */
import { Text, useTheme } from '@paisaroll/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import licences from './data/licences.json';
import { YOU } from './strings';
import { SubScreen } from './ui/SubScreen';

type Licence = (typeof licences)[number];

export function LicencesScreen() {
  const { t } = useTranslation(YOU);
  const [open, setOpen] = useState<string | null>(null);
  return (
    <SubScreen title={t('licences.title')} testID="licences-screen">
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
        <Text variant="body" style={styles.flex}>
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
  flex: { flex: 1 },
});
