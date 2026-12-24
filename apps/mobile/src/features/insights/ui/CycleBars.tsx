/**
 * One bucket's spending by cycle as bars (PRD §8.3). A tap on a column selects it: its full amount is
 * printed below with **See entries** for that cycle (interaction-pass.md IN2). The newest cycle starts
 * selected. A closed cycle's entries come from the server; this cycle's are on the phone.
 */
import { formatInrCompact, paise } from '@paisaroll/engine';
import { Text } from '@paisaroll/ui';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { BarChart } from '@/features/statements/ui/BarChart';

import type { Bucket } from '../model/insights';
import { INSIGHTS } from '../strings';
import { useInsightLabels } from './labels';
import { LinkRow } from './LinkRow';

export interface CycleBar {
  /** The cycle's start date. */
  start: string;
  soFar: boolean;
  paise: number;
}

/** `cycles` is oldest first. */
export function CycleBars({
  bucket,
  title,
  cycles,
  testID,
}: {
  /** See entries opens only this bucket's (owner, 2026-12-23; PRD §6.11). */
  bucket: Bucket;
  title: string;
  cycles: readonly CycleBar[];
  testID: string;
}) {
  const { t } = useTranslation(INSIGHTS);
  const l = useInsightLabels();
  const [picked, setPicked] = useState<string | null>(null);
  if (cycles.length === 0) return null;

  const found = cycles.findIndex((c) => c.start === picked);
  const selected = found === -1 ? cycles.length - 1 : found;
  const shown = cycles[selected]!;
  const top = cycles.reduce((m, c) => (c.paise > m.paise ? c : m));
  const line = (month: string, amount: string) =>
    t(shown.soFar ? 'bucket.selectedSoFar' : 'bucket.selected', { month, amount });

  return (
    <BarChart
      title={title}
      summary={t('bucket.monthsSummary', { month: l.month(top.start), amount: l.words(top.paise) })}
      summaryA11y={t('bucket.monthsSummary', {
        month: l.fullMonth(top.start),
        amount: l.words(top.paise),
      })}
      bars={cycles.map((c) => ({
        label: l.month(c.start),
        value: c.paise,
        valueText: formatInrCompact(paise(c.paise)),
        a11y: `${l.fullMonth(c.start)}, ${l.words(c.paise)}`,
        note: c.soFar ? t('bucket.soFar') : undefined,
      }))}
      highestWord={t('bucket.highest')}
      selected={selected}
      onSelect={(i) => setPicked(cycles[i]!.start)}
      testID={testID}
    >
      <LinkRow
        label={line(l.month(shown.start), l.inr(shown.paise))}
        a11y={`${line(l.fullMonth(shown.start), l.words(shown.paise))}. ${t('bucket.seeEntries')}`}
        onPress={() =>
          router.push({
            pathname: '/entries',
            params: shown.soFar ? { bucket } : { cycle: shown.start, bucket },
          })
        }
        testID={`${testID}-entries`}
      >
        <Text variant="subhead" color="primary">
          {t('bucket.seeEntries')}
        </Text>
      </LinkRow>
    </BarChart>
  );
}
