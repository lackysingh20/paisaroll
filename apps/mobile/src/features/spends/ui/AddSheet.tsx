/**
 * P-AddSheet (PRD §6.7): what to add. Spend, many at once, income, adding money to a goal
 * (conflict-log 103) and "No spend today" work offline; updating the balance and uploading a statement
 * need internet. "Add money
 * to a goal" opens a goal picker in the same sheet, then P-Deposit. "Add an investment" is
 * PROPOSED (categories §8.4) and shown only where the screen opts in.
 */
import { Button, Text, useTheme, BottomSheet, Pressable } from '@paisaroll/ui';
import { useTranslation } from 'react-i18next';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { SPENDS } from '../strings';

export type AddChoice =
  'spend' | 'many' | 'income' | 'investment' | 'balance' | 'statement' | 'noSpend';

export interface AddSheetProps {
  visible: boolean;
  onClose: () => void;
  onChoose: (choice: AddChoice) => void;
  /** "No spend today" only while today has no entries (CL 33). */
  canMarkNoSpend: boolean;
  /** The server can't be reached: online-only rows say "Needs internet". */
  offline: boolean;
  /** Active goals for "Add money to a goal", emergency fund first; no goals, no row. */
  goals?: readonly { id: string; name: string }[];
  /** A goal was picked: open P-Deposit for it. */
  onChooseGoal?: (id: string) => void;
  /** Show "Add an investment" (works offline); the screen must handle the `investment` choice. */
  canAddInvestment?: boolean;
  /** The sheet has gone without a choice (a dismiss). A route that is only this sheet leaves here. */
  onDismissed?: () => void;
}

export function AddSheet({
  visible,
  onClose,
  onChoose,
  canMarkNoSpend,
  offline,
  goals = [],
  onChooseGoal,
  canAddInvestment = false,
  onDismissed,
}: AddSheetProps) {
  const { t } = useTranslation(SPENDS);
  const { colors } = useTheme();
  const pressedFill = usePressedFill();
  const [picking, setPicking] = useState(false);
  const canAddToGoal = onChooseGoal !== undefined && goals.length > 0;
  const close = () => {
    setPicking(false);
    onClose();
  };
  /** The choice, made once the sheet has gone: most open a screen of their own (BottomSheet). */
  const chosen = useRef<(() => void) | null>(null);
  const choose = (run: () => void) => {
    chosen.current = run;
    close();
  };
  const onClosed = () => {
    const run = chosen.current;
    chosen.current = null;
    if (run) run();
    else onDismissed?.();
  };
  if (picking && (!visible || !canAddToGoal)) setPicking(false);
  const rows: {
    choice: AddChoice | 'goal';
    title: string;
    hint: string;
    online?: boolean;
  }[] = [
    { choice: 'spend', title: t('addSheet.spend'), hint: t('addSheet.spendHint') },
    { choice: 'many', title: t('addSheet.many'), hint: t('addSheet.manyHint') },
    { choice: 'income', title: t('addSheet.income'), hint: t('addSheet.incomeHint') },
    ...(canAddInvestment
      ? [
          {
            choice: 'investment' as const,
            title: t('addSheet.investment'),
            hint: t('addSheet.investmentHint'),
          },
        ]
      : []),
    ...(canAddToGoal
      ? [
          {
            choice: 'goal' as const,
            title: t('addSheet.goal'),
            hint: t('addSheet.goalHint'),
          },
        ]
      : []),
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
    <BottomSheet visible={visible} onClose={close} onClosed={onClosed} testID="add-sheet">
      {picking ? (
        <>
          <Text variant="title2" accessibilityRole="header">
            {t('addSheet.goalPickTitle')}
          </Text>
          <View testID="goal-picker">
            {goals.map((goal) => (
              <Pressable
                key={goal.id}
                accessibilityRole="button"
                accessibilityLabel={goal.name}
                onPress={() => choose(() => onChooseGoal?.(goal.id))}
                style={({ pressed }) => [
                  styles.row,
                  {
                    borderBottomColor: colors['border.subtle'],
                    backgroundColor: pressed ? pressedFill : 'transparent',
                  },
                ]}
                testID={`goal-pick-${goal.id}`}
              >
                <Text variant="headline">{goal.name}</Text>
              </Pressable>
            ))}
          </View>
          <Button
            variant="text"
            label={t('addSheet.back')}
            onPress={() => setPicking(false)}
            testID="goal-picker-back"
          />
        </>
      ) : (
        <>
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
                onPress={() =>
                  row.choice === 'goal'
                    ? setPicking(true)
                    : choose(() => onChoose(row.choice as AddChoice))
                }
                testID={`add-${row.choice}`}
              />
            ))}
          </View>
          <Button variant="text" label={t('addSheet.close')} onPress={close} />
        </>
      )}
    </BottomSheet>
  );
}

/** Pressed, on a sheet: in the dark theme the sheet itself is `tint`. */
function usePressedFill() {
  const { colors, scheme } = useTheme();
  return colors[scheme === 'dark' ? 'tint.pressed' : 'tint'];
}

function ActionRow(props: {
  title: string;
  hint: string;
  disabled: boolean;
  onPress: () => void;
  testID: string;
}) {
  const { colors } = useTheme();
  const pressedFill = usePressedFill();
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
          backgroundColor: pressed ? pressedFill : 'transparent',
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
