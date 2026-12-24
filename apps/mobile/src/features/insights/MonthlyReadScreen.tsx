/**
 * P-MonthlyRead, "Your month" (PRD §8.9; engine-spec §13.7): up to 5 story cards from
 * `GET /insights/monthly-read`, each only with data, ending on next month's milestone. Late entries
 * add a note (conflict-log 63, 83), and so does a short first cycle (journeys J7); the server keeps
 * the grade and money type locked. Done opens P-LevelUp when the newest read's level rose and that
 * wasn't shown yet, else offers the I09 invite sheet (conflict-log 90) and goes Home.
 *
 * Not built: the Wrap theme art (A6, not drawn yet), so every theme uses the token colours; Share
 * (P-Share has no identity card yet).
 */
import { IDENTITIES, type AssessmentResult } from '@paisaroll/engine';
import { Loaded, Button, Screen, SkeletonBlock, Text, StatusText } from '@paisaroll/ui';
import { router } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ArtObject } from '@/features/art/ArtObject';
import { emptyArt, monthlyReadArt } from '@/features/art/sources';
import type { components } from '@/core/api';
import { useSession } from '@/core/session/SessionProvider';
import { track } from '@/core/telemetry/analytics';
import { useErrorShown } from '@/core/telemetry/screens';
import { remoteErrorShown } from '@/features/goals/data/goals';
import { loadAssessment } from '@/features/bridge/assessment';
import { levelUpShown, markReadOpened } from '@/features/home/model/prompts';
import { milestoneLines } from '@/features/reveal/model/copy';
import { REVEAL } from '@/features/reveal/strings';
import { useRemote } from '@/features/spends/data/remote';
import { istToday } from '@/features/spends/model/dates';
import { useDateLabels } from '@/features/spends/ui/labels';
import { useInviteSheet } from '@/features/you/InviteSheet';

import { useMonthlyRead } from './data/insights';
import { addDaysIso } from './model/insights';
import {
  cycleAgeDays,
  isShortRead,
  milestoneOf,
  shownCards,
  type MonthlyRead,
  type ReadCard,
} from './model/monthly-read';
import { ProofLine } from './MoneyTypeScreen';
import { INSIGHTS } from './strings';
import { useInsightLabels, type Spoken } from './ui/labels';
import { StatTiles } from './ui/StatTile';
import { StoryCards, useShortWindow, type Story, type StoryView } from './ui/StoryCards';

function leave() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

const plain = (text: string): Spoken => ({ text, a11y: text });

export interface MonthlyReadScreenProps {
  /** A closed cycle's start date. Omitted: the newest closed read, or the month so far. */
  cycle?: string;
  /** Who opened it: `insights` always shows the month so far. */
  from?: string;
}

export function MonthlyReadScreen({ cycle, from }: MonthlyReadScreenProps) {
  const { t } = useTranslation(INSIGHTS);
  const { userId } = useSession();
  const { state, refresh } = useMonthlyRead(
    userId,
    cycle ?? (from === 'insights' ? 'now' : 'latest'),
  );
  useErrorShown(remoteErrorShown(state));

  const short = useShortWindow();
  const inCards = short && state.kind === 'ready';
  const header = (
    <View style={styles.header}>
      <Text variant="title3" accessibilityRole="header" style={styles.flex}>
        {t('read.title')}
      </Text>
      <Button variant="text" label={t('close')} onPress={leave} testID="monthly-read-close" />
    </View>
  );

  return (
    <Screen scroll={false} edges={['top', 'left', 'right', 'bottom']} testID="monthly-read">
      {inCards ? null : header}
      <Loaded
        fill
        skeleton={
          state.kind === 'loading' || state.kind === 'signedOut' ? (
            <SkeletonBlock height={320} />
          ) : null
        }
      >
        {state.kind === 'loading' || state.kind === 'signedOut' ? null : state.kind === 'offline' ||
          state.kind === 'error' ? (
          <View style={styles.section}>
            <ArtObject source={state.kind === 'offline' ? emptyArt.offline : emptyArt.error} />
            <StatusText text={t(state.kind === 'offline' ? 'read.offline' : 'error')} />
            <Button
              variant="secondary"
              label={t('retry')}
              onPress={refresh}
              testID="monthly-read-retry"
            />
          </View>
        ) : (
          <Read
            header={inCards ? header : null}
            read={state.data.read}
            offline={state.offline}
            source={from === 'push' || from === 'insights' ? from : 'home_card'}
            newest={state.data.newest}
          />
        )}
      </Loaded>
    </Screen>
  );
}

function Read({
  header,
  read,
  offline,
  source,
  newest,
}: {
  /** The screen's own, when it scrolls with the cards. */
  header: ReactNode;
  read: MonthlyRead;
  offline: boolean;
  source: 'push' | 'home_card' | 'insights';
  /** The newest closed read. */
  newest: boolean;
}) {
  const { t } = useTranslation(INSIGHTS);
  const { userId } = useSession();
  const dates = useDateLabels();
  const story = useStory(read);
  const [today] = useState(() => istToday(Date.now()));
  const cards = shownCards(read);
  const total = cards.length;
  const { theme, soFar } = read;
  const age = cycleAgeDays(read, today);
  const levelChange = (newest && cards.find((c) => c.kind === 'next_month')?.levelChange) || null;
  // The assessment whose rise this read reports, to know if P-LevelUp already showed it. An API that
  // doesn't name it yet: the latest one. P-LevelUp checks again itself.
  const { levelRiseAssessmentId } = read;
  const askLatest = levelChange !== null && !levelRiseAssessmentId;
  const latest = useRemote(`monthly-read:assessment:${askLatest}`, async (api) =>
    askLatest ? loadAssessment(api) : null,
  ).state;
  const invite = useInviteSheet('monthly_read');

  function done() {
    const id = levelRiseAssessmentId ?? (latest.kind === 'ready' ? latest.data?.id : undefined);
    const shown = !!userId && !!id && levelUpShown(userId, id);
    if (levelChange && !shown)
      router.replace({
        pathname: '/level-up',
        params: {
          from: levelChange.from,
          ...(levelRiseAssessmentId ? { assessment: levelRiseAssessmentId } : {}),
        },
      });
    else invite.offer(leave);
  }

  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    track('monthly_read_opened', { source, cycle_age_days: age });
  }, [source, age]);

  // Journeys §4: Home's card shows "until opened", whichever way the newest read was opened.
  useEffect(() => {
    if (userId && newest) markReadOpened(userId, read.cycle.start);
  }, [userId, newest, read.cycle.start]);

  const onView = (card: StoryView<ReadCard['kind']>) => {
    track('monthly_read_card_viewed', { card_index: card.index, card_code: card.code });
    if (card.last) track('monthly_read_completed', { cards_seen: card.seen, theme_code: theme });
  };

  const top = (
    <>
      {header}
      <View>
        <Text
          variant="subhead"
          color="text.2"
          accessibilityLabel={dates.spoken.cycle(
            read.cycle.start as never,
            read.cycle.end as never,
            today,
          )}
        >
          {dates.cycle(read.cycle.start as never, read.cycle.end as never, today)}
        </Text>
        {soFar ? (
          <Text variant="footnote" color="text.2">
            {t('read.soFar')}
          </Text>
        ) : null}
        {read.coveredDays !== undefined ? (
          <Text variant="footnote" color="text.2" testID="monthly-read-covered">
            {t('read.covered', { count: read.coveredDays })}
          </Text>
        ) : null}
        {read.updatedWithLateEntries ? (
          <Text variant="footnote" color="text.2">
            {t('read.lateEntries')}
          </Text>
        ) : null}
        {offline ? (
          <StatusText variant="footnote" color="text.2" text={t('offlineCached')} />
        ) : null}
      </View>
    </>
  );

  return (
    <>
      {header && total > 0 ? null : top}
      {total === 0 ? (
        <Text variant="body">{t('read.empty')}</Text>
      ) : (
        <StoryCards
          header={header ? top : null}
          testID="monthly-read"
          cards={cards.map((c) => ({ ...story(c), art: monthlyReadArt[c.kind] }))}
          onView={onView}
          footer={
            <>
              {isShortRead(read) ? (
                <Text variant="body" color="text.2">
                  {t('read.short')}
                </Text>
              ) : null}
              <Button label={t('read.done')} onPress={done} testID="monthly-read-done" />
              {/* Conflict-log 107 F4: the identity share card, from the saved assessment. */}
              <Button
                variant="text"
                label={t('read.share')}
                onPress={() => router.push('/share/identity?from=assessment')}
                testID="monthly-read-share"
              />
            </>
          }
        />
      )}
      {invite.sheet}
    </>
  );
}

/** Each card's heading and content. */
function useStory(read: MonthlyRead): (card: ReadCard) => Story<ReadCard['kind']> {
  const { t } = useTranslation(INSIGHTS);
  const { t: tr } = useTranslation(REVEAL);
  const l = useInsightLabels();
  const line = (s: Spoken) => (
    <Text variant="title3" color="text.2" accessibilityLabel={s.a11y}>
      {s.text}
    </Text>
  );
  const grade = (
    key: 'grade.overallA11y' | 'read.lastMonth',
    g: components['schemas']['OverallGrade'],
  ): Spoken => ({
    text: t(key, { grade: g }),
    a11y: t(key, { grade: t(`grade.spoken.${g}`) }),
  });

  /** This month's entries come from the phone; a closed month's from the server, by its cycle. */
  const openEntries = (filter: { day?: string; category?: string }) =>
    router.push({
      pathname: '/entries',
      params: read.soFar ? filter : { ...filter, cycle: read.cycle.start },
    });

  return (card) => {
    switch (card.kind) {
      case 'headline': {
        const logged = plain(t('read.logged', { count: card.daysLogged }));
        if (card.savedPaise <= 0) return { code: card.kind, heading: logged, body: null };
        const { goalName } = card;
        return {
          code: card.kind,
          heading: l.both((f) =>
            goalName
              ? t('read.savedFor', { amount: f(card.savedPaise), goal: goalName })
              : t('read.saved', { amount: f(card.savedPaise) }),
          ),
          body: card.daysLogged > 0 ? line(logged) : null,
        };
      }
      case 'numbers': {
        const { biggestDay, topCategory, bucketsWithinPlan: within, bucketsPlanned } = card;
        const carried = card.rollCarriedPaise ?? 0;
        const month = l.fullMonth(addDaysIso(read.cycle.end, 1));
        return {
          code: card.kind,
          heading: plain(t('read.numbers')),
          body: (
            <>
              <StatTiles
                tiles={[
                  { label: t('read.spent'), value: l.both((f) => f(card.spentPaise)) },
                  ...(biggestDay
                    ? [
                        {
                          label: t('read.biggestDay'),
                          value: {
                            text: `${l.shortDay(biggestDay.date)} · ${l.inr(biggestDay.spentPaise)}`,
                            a11y: `${l.longDay(biggestDay.date)}, ${l.words(biggestDay.spentPaise)}`,
                          },
                          opens: {
                            onPress: () => openEntries({ day: biggestDay.date }),
                            hint: t('dayMap.opens'),
                            testID: 'monthly-read-biggest-day',
                          },
                        },
                      ]
                    : []),
                  ...(topCategory
                    ? [
                        {
                          label: t('read.topCategory'),
                          value: plain(l.category(topCategory)),
                          opens: {
                            onPress: () => openEntries({ category: topCategory }),
                            hint: t('tiles.open'),
                            testID: 'monthly-read-top-category',
                          },
                        },
                      ]
                    : []),
                  { label: t('read.noSpendDays'), value: plain(String(card.noSpendDays)) },
                ]}
              />
              {/* PROPOSED: nothing within plan isn't said here; Insights has each bucket. */}
              {within && bucketsPlanned
                ? line(plain(t('read.withinPlan', { within, planned: bucketsPlanned })))
                : null}
              {carried > 0
                ? line(l.both((f) => t('read.rollCarried', { amount: f(carried), month })))
                : null}
              <Text variant="footnote" color="text.2">
                {t('read.investments')}
              </Text>
              <Button
                variant="secondary"
                label={t('read.entries')}
                onPress={() =>
                  router.push(
                    read.soFar
                      ? '/entries'
                      : { pathname: '/entries', params: { cycle: read.cycle.start } },
                  )
                }
                testID="monthly-read-entries"
              />
            </>
          ),
        };
      }
      case 'report_card': {
        const rc = card.reportCard;
        if (rc.status === 'building_baseline')
          return {
            code: card.kind,
            heading: plain(t('grade.building')),
            body: line(plain(t('grade.buildingBody', { count: rc.cyclesLeft }))),
          };
        return {
          code: card.kind,
          heading: plain(t('grade.title')),
          body: (
            <>
              {line(grade('grade.overallA11y', rc.overall))}
              {card.previousOverall ? line(grade('read.lastMonth', card.previousOverall)) : null}
              {rc.fixOne
                ? line(plain(t('grade.fixOne', { category: l.category(rc.fixOne) })))
                : null}
            </>
          ),
        };
      }
      case 'money_type': {
        const mt = card.moneyType;
        if (mt.status === 'locked') return { code: card.kind, heading: plain(''), body: null };
        return {
          code: card.kind,
          heading: plain(l.type(mt.type)),
          body: (
            <>
              <ProofLine line={l.proof(mt.type, mt.proof)} color="ink" />
              {mt.also ? line(plain(t('moneyType.also', { type: l.type(mt.also) }))) : null}
            </>
          ),
        };
      }
      case 'next_month': {
        const { next } = card;
        let milestone: Spoken;
        let note: string | null = null;
        if (next.kind === 'improve' && next.next) {
          // The read carries the step's key only, so its title is the target.
          const title = next.step
            ? tr(`steps.${next.step}.title`)
            : tr('milestone.target.keepGoing');
          const values = {
            target: title.charAt(0).toLowerCase() + title.slice(1),
            identity: IDENTITIES[next.next].name,
          };
          milestone = { text: tr('milestone.text', values), a11y: tr('milestone.a11y', values) };
        } else {
          const m = milestoneLines(tr, { next: milestoneOf(next) } as AssessmentResult);
          milestone = { text: m.line.text, a11y: m.line.label };
          note = m.note;
        }
        return {
          code: card.kind,
          heading: plain(t('read.nextMonth')),
          body: (
            <>
              {line(milestone)}
              {note ? line(plain(note)) : null}
              {card.levelChange ? line(plain(t('read.levelTeaser'))) : null}
            </>
          ),
        };
      }
    }
  };
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  section: { gap: 8 },
});
