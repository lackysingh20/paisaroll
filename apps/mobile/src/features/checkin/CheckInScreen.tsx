/**
 * P-CheckIn, the weekly check-in (PRD §9.6; journeys J5 steps 4–7): up to 5 story cards from
 * `GET /checkins/current`, each only with data. The first check-in ends with the freeze intro (I04).
 * Done finishes it on the server (online only), says the coins earned and goes Home. No haptic
 * (motion-haptics.md §6.5).
 */
import { FREEZE } from '@paisaroll/engine';
import {
  CoinGlyph,
  Loaded,
  Button,
  Card,
  Screen,
  showToast,
  SkeletonBlock,
  Text,
  useTheme,
  StatusText,
} from '@paisaroll/ui';
import { router } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { radii } from '@paisaroll/design-tokens';
import { StyleSheet, View } from 'react-native';

import { ArtObject } from '@/features/art/ArtObject';
import { checkinArt, emptyArt } from '@/features/art/sources';
import { unwrap, type components } from '@/core/api';
import { useSession } from '@/core/session/SessionProvider';
import { track } from '@/core/telemetry/analytics';
import { errorShownOf, useErrorShown, type ErrorShown } from '@/core/telemetry/screens';
import { remoteErrorShown, useGoals } from '@/features/goals/data/goals';
import { HOME } from '@/features/home/strings';
import { daysBetweenIso } from '@/features/insights/model/insights';
import { useInsightLabels, type Spoken } from '@/features/insights/ui/labels';
import { StatTiles } from '@/features/insights/ui/StatTile';
import {
  StoryCards,
  useShortWindow,
  type Story,
  type StoryView,
} from '@/features/insights/ui/StoryCards';
import { stepAction } from '@/features/reveal/model/step-action';
import { REVEAL } from '@/features/reveal/strings';
import { StreakStrip } from '@/features/rewards/ui/StreakStrip';
import { errorCode, memoryCache, useRemote } from '@/features/spends/data/remote';
import { istToday } from '@/features/spends/model/dates';

import { finishCheckin } from './data/complete';
import { CHECKIN } from './strings';

type Checkin = NonNullable<components['schemas']['Checkin']>;
type CheckinCard = Checkin['cards'][number];

const KINDS: readonly string[] = [
  'your_week',
  'spending',
  'win',
  'try_next',
  'coming_up',
] satisfies CheckinCard['kind'][];

function leave() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

const plain = (text: string): Spoken => ({ text, a11y: text });

export function CheckInScreen({ from }: { from?: string }) {
  const { t } = useTranslation(CHECKIN);
  const { userId } = useSession();
  const key = `checkin:${userId}`;
  const { state, refresh } = useRemote<{ checkin: Checkin | null }>(
    key,
    (api) => unwrap(api.GET('/checkins/current')),
    memoryCache(key),
  );
  useErrorShown(remoteErrorShown(state));
  const checkin = state.kind === 'ready' ? state.data.checkin : null;

  const short = useShortWindow();
  const inCards = short && checkin !== null && !checkin.completedAt;
  const header = (
    <View style={styles.header}>
      <Text variant="title3" accessibilityRole="header" style={styles.flex}>
        {t('title')}
      </Text>
      <Button variant="text" label={t('close')} onPress={leave} testID="check-in-close" />
    </View>
  );

  return (
    <Screen scroll={false} edges={['top', 'left', 'right', 'bottom']} testID="check-in">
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
            <StatusText text={t(state.kind === 'offline' ? 'offline' : 'error')} />
            <Button
              variant="secondary"
              label={t('retry')}
              onPress={refresh}
              testID="check-in-retry"
            />
          </View>
        ) : !checkin ? (
          <Text variant="body" testID="check-in-none">
            {t('none')}
          </Text>
        ) : checkin.completedAt ? (
          <Text variant="body">{t('finished')}</Text>
        ) : (
          // A new week's check-in starts again at its first card.
          <Cards
            key={checkin.id}
            header={inCards ? header : null}
            checkin={checkin}
            offline={state.offline}
            source={from === 'push' ? 'push' : 'home_card'}
            onEnded={refresh}
          />
        )}
      </Loaded>
    </Screen>
  );
}

function Cards({
  header,
  checkin,
  offline,
  source,
  onEnded,
}: {
  /** The screen's own, when it scrolls with the cards. */
  header: ReactNode;
  checkin: Checkin;
  offline: boolean;
  source: 'push' | 'home_card';
  onEnded: () => void;
}) {
  const { t } = useTranslation(CHECKIN);
  const { t: th } = useTranslation(HOME);
  const { api, userId } = useSession();
  const l = useInsightLabels();
  const story = useStory(checkin);
  const seen = useRef(0);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<{ text: string; failure: ErrorShown } | null>(null);
  useErrorShown(problem?.failure ?? null);

  useEffect(() => {
    track('checkin_opened', { source });
  }, [source]);

  const onView = (card: StoryView<CheckinCard['kind']>) => {
    seen.current = card.seen;
    track('checkin_card_viewed', { card_index: card.index, card_code: card.code });
  };

  async function done() {
    if (!userId) return;
    setBusy(true);
    setProblem(null);
    try {
      const coins = await finishCheckin(api, checkin, userId);
      // AR8: the first check-in shows once per account. Best effort: Done never waits for it.
      if (checkin.first)
        void api
          .PUT('/me/moments/{moment}', { params: { path: { moment: 'first_checkin' } } })
          .catch(() => {});
      track('checkin_completed', { cards_seen: seen.current });
      if (coins > 0)
        showToast(t('toast.coins', { count: coins }), undefined, <CoinGlyph size={24} />);
      else showToast(t('toast.done'));
      leave();
    } catch (e) {
      const code = errorCode(e);
      if (code === 'not_found') {
        // Left open past its week: trying again can't work, so load the one available now.
        showToast(t('ended'));
        onEnded();
      } else {
        setProblem({
          text: t(code === 'network' ? 'offlineDone' : 'error'),
          failure: errorShownOf(e),
        });
      }
    } finally {
      setBusy(false);
    }
  }

  // None when this version knows none of them; Done still finishes the check-in.
  const cards = checkin.cards.filter((c) => KINDS.includes(c.kind));
  const footer = (
    <>
      {checkin.first ? (
        <Card style={styles.section}>
          <Text variant="body">{th('context.freezeIntro', { count: FREEZE.costCoins })}</Text>
          <Button
            variant="secondary"
            label={th('context.getFreeze')}
            onPress={() => router.push('/rewards/freeze?from=checkin')}
            testID="check-in-freeze"
          />
        </Card>
      ) : null}
      {problem ? <StatusText tone="error" text={problem.text} /> : null}
      <Button
        label={t('done')}
        disabled={busy}
        onPress={() => void done()}
        testID="check-in-done"
      />
    </>
  );

  const top = (
    <>
      {header}
      <View>
        <Text
          variant="subhead"
          color="text.2"
          accessibilityLabel={t('week', { day: l.longDay(checkin.weekEnding) })}
        >
          {t('week', { day: l.shortDay(checkin.weekEnding) })}
        </Text>
        {offline ? (
          <StatusText variant="footnote" color="text.2" text={t('offlineCached')} />
        ) : null}
      </View>
    </>
  );

  return (
    <>
      {header && cards.length > 0 ? null : top}
      {cards.length === 0 ? (
        <View style={styles.section}>{footer}</View>
      ) : (
        <StoryCards
          header={header ? top : null}
          testID="check-in"
          cards={cards.map((c) => ({ ...story(c), art: checkinArt[c.kind] }))}
          onView={onView}
          footer={footer}
        />
      )}
    </>
  );
}

/** Each card's heading and content. */
function useStory(checkin: Checkin): (card: CheckinCard) => Story<CheckinCard['kind']> {
  const { t } = useTranslation(CHECKIN);
  const { t: tr } = useTranslation(REVEAL);
  const l = useInsightLabels();
  const [today] = useState(() => istToday(Date.now()));
  const goals = useGoals().state;
  const line = (s: Spoken, key?: number) => (
    <Text key={key} variant="title3" color="text.2" accessibilityLabel={s.a11y}>
      {s.text}
    </Text>
  );

  return (card) => {
    switch (card.kind) {
      case 'your_week':
        return {
          code: card.kind,
          heading: plain(t('yourWeek.title')),
          body: (
            <>
              {card.daysLogged > 0
                ? line(plain(t('yourWeek.logged', { count: card.daysLogged })))
                : null}
              {card.streak > 0 ? line(plain(t('yourWeek.streak', { count: card.streak }))) : null}
              {/* CI1: the week's days. A week with nothing logged has no strip. */}
              {checkin.weekDays && card.daysLogged > 0 ? (
                <StreakStrip days={checkin.weekDays} endsToday={false} />
              ) : null}
            </>
          ),
        };
      case 'spending': {
        const left = card.lifestyleLeftPaise;
        const planned = card.lifestylePlannedPaise ?? null;
        return {
          code: card.kind,
          heading: plain(t('spending.title')),
          body: (
            <>
              <StatTiles
                tiles={[
                  { label: t('spending.spent'), value: l.both((f) => f(card.spentThisWeekPaise)) },
                  ...(left === null
                    ? []
                    : [{ label: t('spending.lifestyle'), value: l.both((f) => f(left)) }]),
                ]}
              />
              {left !== null && planned !== null && planned > 0 ? (
                <LifestyleBar planned={planned} left={left} />
              ) : null}
            </>
          ),
        };
      }
      case 'win': {
        const saved = card.amountPaise;
        const win =
          card.win === 'goal_deposit'
            ? saved === null
              ? plain(t('win.goal_deposit_plain'))
              : l.both((f) => t('win.goal_deposit', { amount: f(saved) }))
            : card.win === 'no_spend_days'
              ? plain(t('win.no_spend_days', { count: card.days ?? 1 }))
              : plain(t('win.bucket_within_plan'));
        return { code: card.kind, heading: plain(t('win.title')), body: line(win) };
      }
      case 'try_next': {
        // Never null in the contract; the generated type borrows NextMilestone's nullable step.
        const step = card.step!;
        // CI2: LV1's step-to-screen table. The card carries the key only, so never a "Confirm…" step.
        const action = stepAction({ key: step, confirm: false }, goals);
        return {
          code: card.kind,
          heading: plain(t('tryNext')),
          body: (
            <>
              {line(plain(tr(`steps.${step}.title`)))}
              {action ? (
                <Button
                  variant="secondary"
                  label={tr(`steps.buttons.${action.label}`)}
                  onPress={() => router.push(action.href)}
                  testID="check-in-try-next-action"
                />
              ) : null}
            </>
          ),
        };
      }
      case 'coming_up': {
        // The server counts from the day it made the check-in, which stays open for a week.
        const days = card.daysToSalary - daysBetweenIso(checkin.weekEnding, today);
        return {
          code: card.kind,
          heading: plain(t('comingUp.title')),
          body: (
            <>
              {card.bills.length === 0 ? line(plain(t('comingUp.noBills'))) : null}
              {card.bills.map((b, i) =>
                line(
                  {
                    text: `${b.name} · ${l.inr(b.amountPaise)} · ${t('comingUp.due', { day: l.shortDay(b.dueDate) })}`,
                    a11y: `${b.name}, ${l.words(b.amountPaise)}, ${t('comingUp.due', { day: l.longDay(b.dueDate) })}`,
                  },
                  i,
                ),
              )}
              {days > 0 ? line(plain(t('comingUp.toSalary', { count: days }))) : null}
            </>
          ),
        };
      }
    }
  };
}

/**
 * PlanBar, summary variant (components.md §17; interaction-pass CI1): what Lifestyle has used of
 * this cycle's Lifestyle and Roll, with the numbers printed under it. Static. `left` comes clamped
 * at 0 from the server, so all used says so instead of a spent figure it can't know.
 */
function LifestyleBar({ planned, left }: { planned: number; left: number }) {
  const { t } = useTranslation(CHECKIN);
  const { colors } = useTheme();
  const l = useInsightLabels();
  const spent = planned - left;
  const line = (f: (paise: number) => string, spoken = false) =>
    left === 0
      ? t(spoken ? 'spending.barAllUsedA11y' : 'spending.barAllUsed', { planned: f(planned) })
      : t(spoken ? 'spending.barA11y' : 'spending.bar', { planned: f(planned), spent: f(spent) });
  return (
    <View accessible accessibilityLabel={line(l.words, true)} testID="check-in-lifestyle-bar">
      <View style={[styles.track, { backgroundColor: colors.tint }]}>
        <View
          style={[
            styles.fill,
            {
              width: `${Math.min(100, (spent / planned) * 100)}%`,
              backgroundColor: colors.primary,
            },
          ]}
        />
      </View>
      <Text variant="footnote" color="text.2">
        {line(l.inr)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: 8, borderRadius: radii.pill, overflow: 'hidden', marginVertical: 8 },
  fill: { height: '100%', borderRadius: radii.pill },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  section: { gap: 8 },
});
