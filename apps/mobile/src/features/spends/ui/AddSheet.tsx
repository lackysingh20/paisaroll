/**
 * P-AddSheet (PRD §6.7): what to add. Spend, many at once, income and "No spend today" work offline;
 * updating the balance and uploading a statement need internet. Investment and goal deposit rows
 * come with their features (investment waits for sign-off, categories §8.4; goals are M2).
 */
import { Button, Text, useTheme } from '@paisaroll/ui';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { BottomSheet } from '@/features/reveal/ui/BottomSheet';

import { SPENDS } from '../strings';

export type AddChoice = 'spend' | 'many' | 'income' | 'balance' | 'statement' | 'noSpend';

export interface AddSheetProps {
  visible: boolean;
  onClose: () => void;
  onChoose: (choice: AddChoice) => void;
  /** "No spend today" only while today has no entries (CL 33). */
  canMarkNoSpend: boolean;
  /** The server can't be reached: online-only rows say "Needs internet". */
  offline: boolean;
}

export function AddSheet({ visible, onClose, onChoose, canMarkNoSpend, offline }: AddSheetProps) {
  const { t } = useTranslation(SPENDS);
  const rows: { choice: AddChoice; title: string; hint: string; online?: boolean }[] = [
    { choice: 'spend', title: t('addSheet.spend'), hint: t('addSheet.spendHint') },
    { choice: 'many', title: t('addSheet.many'), hint: t('addSheet.manyHint') },
    { choice: 'income', title: t('addSheet.income'), hint: t('addSheet.incomeHint') },
    {
      choice: 'balance',
      title: t('addSheet.balance'),
      hint: t('addSheet.balanceHint'),
      online: true,
    },
    {
      choice: 'statement',
      title: t('addSheet.statement'),
      hint: t('addSheet.statementHint'),
      online: true,
    },
    ...(canMarkNoSpend
      ? [
          {
            choice: 'noSpend' as const,
            title: t('addSheet.noSpend'),
            hint: t('addSheet.noSpendHint'),
          },
        ]
      : []),
  ];
  return (
    <BottomSheet visible={visible} onClose={onClose} testID="add-sheet">
      <Text variant="title2" accessibilityRole="header">
        {t('addSheet.title')}
      </Text>
      <View>
        {rows.map((row) => (
          <ActionRow
            key={row.choice}
            title={row.title}
            hint={row.online && offline ? t('addSheet.needsInternet') : row.hint}
            disabled={row.online === true && offline}
            onPress={() => onChoose(row.choice)}
            testID={`add-${row.choice}`}
          />
        ))}
      </View>
      <Button variant="text" label={t('addSheet.close')} onPress={onClose} />
    </BottomSheet>
  );
}

function ActionRow(props: {
  title: string;
  hint: string;
  disabled: boolean;
  onPress: () => void;
  testID: string;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${props.title}, ${props.hint}`}
      accessibilityState={{ disabled: props.disabled }}
      disabled={props.disabled}
      onPress={props.onPress}
      style={({ pressed }) => [
        styles.row,
        {
          borderBottomColor: colors['border.subtle'],
          backgroundColor: pressed ? colors.tint : 'transparent',
        },
      ]}
      testID={props.testID}
    >
      <Text variant="headline" color={props.disabled ? 'text.3' : 'ink'}>
        {props.title}
      </Text>
      <Text variant="subhead" color={props.disabled ? 'text.3' : 'text.2'}>
        {props.hint}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 72,
    justifyContent: 'center',
    gap: 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
