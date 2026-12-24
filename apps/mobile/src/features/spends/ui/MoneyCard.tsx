/**
 * The balance card on P-Spends (PRD §6.6 row 2; §6.2 money card variants): left until salary, ₹ a
 * day, days to salary, "Updated X ago · Edit", and Income · Spent · Lifestyle left. Outdated (I07,
 * journeys J10) and "Update your balance" replace it.
 */
import { radii, touchTarget } from '@paisaroll/design-tokens';
import { amountToWords, localDate, paise, type LocalDate } from '@paisaroll/engine';
import {
  Loaded,
  AmountText,
  Button,
  Card,
  Crossfade,
  Icon,
  SkeletonBlock,
  Text,
  useTheme,
  StatusText,
  Pressable,
} from '@paisaroll/ui';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import type { SummaryState } from '../data/hooks';
import { useRemote } from '../data/remote';
import { unwrap } from '@/core/api';
import type { LocalEntry } from '@/core/outbox';
import { NETWORK_ERROR, useErrorShown } from '@/core/telemetry/screens';
import { TabSavedLine } from '@/core/shell/OfflineBanner';
import { localSummary } from '../model/summary';
import { SPENDS } from '../strings';
import { useDateLabels } from './labels';

export interface MoneyCardProps {
  state: SummaryState;
  entries: readonly LocalEntry[];
  today: LocalDate;
  now: number;
  onRetry: () => void;
  /** Home: the main amount opens P-Spends (PRD §6.2 row 5). Omitted on P-Spends itself. */
  onOpen?: () => void;
}

export function MoneyCard(props: MoneyCardProps) {
  const { state } = props;
  useErrorShown(
    state.kind === 'offline' ? NETWORK_ERROR : state.kind === 'error' ? state.failure : null,
  );

  return (
    <Loaded skeleton={state.kind === 'loading' ? <SkeletonBlock height={180} /> : null}>
      <Content {...props} />
    </Loaded>
  );
}

function Content({ state, entries, today, now, onRetry, onOpen }: MoneyCardProps) {
  const { t } = useTranslation(SPENDS);
  const labels = useDateLabels();
  // Day 1 of the tracker (PRD §6.2 money card variants): the salary and its date stand in for
  // Income and Lifestyle left, which are still empty.
  const tracker = useRemote('home:tracker', (c) => unwrap(c.GET('/tracker/profile'))).state;
  const dayOne = tracker.kind === 'ready' && tracker.data.trackingSince === today;

  if (state.kind === 'notSetUp')
    return (
      <Card testID="card-not-set-up">
        <Text variant="title3">{t('card.notSetUpTitle')}</Text>
        <Text variant="body" color="text.2">
          {t('card.notSetUpBody')}
        </Text>
        <Button
          label={t('card.setUp')}
          onPress={() => router.push('/setup')}
          testID="card-set-up"
        />
      </Card>
    );
  if (state.kind !== 'ready')
    return (
      <Card testID="card-error">
        {state.kind === 'offline' ? (
          <TabSavedLine text={t('card.offline')} />
        ) : (
          <StatusText text={t('card.error')} />
        )}
        <Button variant="secondary" label={t('card.retry')} onPress={onRetry} />
      </Card>
    );

  const { summary } = state;
  const s = localSummary(summary, entries, today);
  const updatedAgo = labels.ago(Date.parse(summary.balanceUpdatedAt), now);
  const toBalance = () => router.push('/balance');
  const toLifestyle = () => router.push('/insights/bucket/lifestyle');

  if (summary.outdated)
    return (
      <Card testID="card-outdated">
        <Text variant="subhead" color="text.2">
          {t('card.outdatedLabel', { ago: updatedAgo })}
        </Text>
        <AmountText paise={paise(s.balancePaise)} variant="amountL" color="text.3" />
        <Text variant="body">
          {t(
            summary.outdated === 'salary_not_credited'
              ? 'card.outdatedSalary'
              : 'card.outdatedStale',
          )}
        </Text>
        <Button label={t('card.updateAction')} onPress={toBalance} testID="card-outdated-update" />
      </Card>
    );

  if (s.updateBalance)
    return (
      <Card testID="card-update">
        <Text variant="title3">{t('card.updateTitle')}</Text>
        <Text variant="body" color="text.2">
          {t('card.updateBody')}
        </Text>
        <Button label={t('card.updateAction')} onPress={toBalance} />
      </Card>
    );

  const perDay =
    s.leftPaise > 0
      ? `${amountToWords(paise(s.perDayPaise))} ${t('card.perDay')} · ${t('card.daysToSalary', { count: s.daysToSalary })}`
      : t('card.zeroPerDay');
  const mainLabel = `${t('card.left')}, ${amountToWords(paise(Math.max(s.leftPaise, 0)))}. ${perDay}`;
  const main = (
    <>
      <Text variant="subhead" color="onDark.muted">
        {t('card.left')}
      </Text>
      <AmountText
        paise={paise(Math.max(s.leftPaise, 0))}
        variant="amountXL"
        color="text.onInverse"
        testID="left-until-salary"
      />
      {s.leftPaise > 0 ? (
        <View style={styles.row}>
          <Crossfade value={s.perDayPaise}>
            <AmountText paise={paise(s.perDayPaise)} variant="amountM" color="text.onInverse" />
          </Crossfade>
          <Text variant="body" color="text.onInverse">
            {` ${t('card.perDay')} · ${t('card.daysToSalary', { count: s.daysToSalary })}`}
          </Text>
        </View>
      ) : (
        <Text variant="body" color="text.onInverse">
          {t('card.zeroPerDay')}
        </Text>
      )}
    </>
  );
  return (
    <Card variant="hero" style={styles.hero} testID="card-balance">
      {onOpen ? (
        <Area label={mainLabel} onPress={onOpen} style={styles.main} testID="card-open">
          <View style={[styles.flex, styles.hero]}>{main}</View>
          <Chevron />
        </Area>
      ) : (
        main
      )}
      <View style={styles.row}>
        <Text variant="footnote" color="onDark.muted" style={styles.flex}>
          {t('card.updated', { ago: updatedAgo })}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('card.editA11y')}
          onPress={toBalance}
          hitSlop={12}
          style={styles.link}
          testID="card-edit"
        >
          <Text variant="headline" color="accent.onInverse">
            {t('card.edit')}
          </Text>
        </Pressable>
      </View>
      {dayOne ? (
        <View style={styles.stats}>
          {tracker.data.salaryPaise !== null ? (
            <Stat label={t('card.salary')} paise={tracker.data.salaryPaise} />
          ) : null}
          <View style={styles.stat} accessible testID="card-next-salary">
            <Text variant="footnote" color="onDark.muted">
              {t('card.nextSalary')}
            </Text>
            <Text
              variant="headline"
              color="text.onInverse"
              accessibilityLabel={labels.spoken.day(localDate(summary.cycle.nextSalaryDate), today)}
            >
              {labels.day(localDate(summary.cycle.nextSalaryDate), today)}
            </Text>
          </View>
          <Stat
            label={t('card.spent')}
            paise={s.spentPaise}
            onPress={() => router.push('/entries')}
            testID="card-spent"
          />
        </View>
      ) : (
        <View style={styles.stats}>
          <Stat label={t('card.income')} paise={s.incomePaise} />
          <Stat
            label={t('card.spent')}
            paise={s.spentPaise}
            onPress={() => router.push('/entries')}
            testID="card-spent"
          />
          {s.lifestyleLeftPaise !== null ? (
            s.beyondRollPaise > 0 ? (
              <Stat
                label={t('card.beyondRoll')}
                paise={s.beyondRollPaise}
                onPress={toLifestyle}
                testID="card-lifestyle"
              />
            ) : (
              <Stat
                label={t('card.lifestyleLeft')}
                paise={s.lifestyleLeftPaise}
                onPress={toLifestyle}
                testID="card-lifestyle"
              />
            )
          ) : null}
        </View>
      )}
      {state.offline ? (
        <TabSavedLine variant="footnote" color="onDark.muted" text={t('card.offline')} />
      ) : null}
    </Card>
  );
}

/** PROPOSED: how strongly `tint` covers a pressed area, as on a pressed hero Card. */
const PRESSED_TINT = 0.12;

/** One press area of the card. Each is its own button, side by side, never one inside another. */
function Area({
  label,
  onPress,
  style,
  testID,
  children,
}: {
  label: string;
  onPress: () => void;
  style: ViewStyle;
  testID: string;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={style}
      testID={testID}
    >
      {({ pressed }) => (
        <>
          {pressed ? (
            <View
              pointerEvents="none"
              style={[styles.pressed, { backgroundColor: colors.tint, opacity: PRESSED_TINT }]}
            />
          ) : null}
          {children}
        </>
      )}
    </Pressable>
  );
}

function Chevron() {
  return <Icon name="chevron_right" size={16} color="onDark.muted" />;
}

/** Stats wrap, so at 200% text they stack instead of clipping (PRD §6.19). */
function Stat({
  label,
  paise: amount,
  onPress,
  testID,
}: {
  label: string;
  paise: number;
  onPress?: () => void;
  testID?: string;
}) {
  const body = (
    <>
      <View style={styles.statLabel}>
        <Text variant="footnote" color="onDark.muted">
          {label}
        </Text>
        {onPress ? <Chevron /> : null}
      </View>
      <AmountText paise={paise(amount)} variant="amountM" color="text.onInverse" />
    </>
  );
  if (onPress && testID)
    return (
      <Area
        label={`${label}, ${amountToWords(paise(amount))}`}
        onPress={onPress}
        style={styles.stat}
        testID={testID}
      >
        {body}
      </Area>
    );
  return (
    <View style={styles.stat} accessible>
      {body}
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
  flex: { flex: 1 },
  link: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 8 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, paddingTop: 8 },
  stat: { gap: 2, minWidth: 96, minHeight: touchTarget },
  statLabel: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  main: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: touchTarget },
  // Reaches a little past the text, so the tint isn't tight against it.
  pressed: {
    position: 'absolute',
    top: -4,
    bottom: -4,
    left: -8,
    right: -8,
    borderRadius: radii.sm,
  },
});
