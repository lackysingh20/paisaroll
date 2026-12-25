/**
 * P-Home (PRD §6.2), first part: greeting, coins, streak, the money card (WS8's MoneyCard, with the
 * "not set up" variant and its Set up button here), the add bar, the skip path's "Find your money
 * level" card, and today's micro-insight. On arrival after sign-in it saves the quiz plan left on the
 * phone (journeys J1 step 15), then opens P-Setup when the tracker isn't set up.
 * Still to come (WS-7 status): what changed, the bridge card, the contextual card slot, P-FirstSpend.
 */
import {
  FREEZE,
  IDENTITIES,
  IDENTITY_KEYS,
  addDays,
  formatInr,
  localDate,
  paise,
  type LocalDate,
} from '@paisaroll/engine';
import {
  Button,
  Card,
  Screen,
  Text,
  haptic,
  ConfirmSheet,
  showToast,
  VoiceInputBar,
  StatusText,
} from '@paisaroll/ui';
import { router, useFocusEffect, useIsFocused } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState, StyleSheet, View } from 'react-native';

import { OfflineBanner } from '@/core/shell/OfflineBanner';
import { useTabSelected } from '@/core/shell/useTabSelected';
import { ApiError, unwrap, type ApiClient } from '@/core/api';
import { useOutbox, type Outbox } from '@/core/outbox';
import { consentVersion, useAppConfig } from '@/core/config';
import { useSession } from '@/core/session/SessionProvider';
import { setCommonProperties, track, useTelemetry } from '@/core/telemetry';
import {
  NETWORK_ERROR,
  errorShownOf,
  useErrorShown,
  type ErrorShown,
} from '@/core/telemetry/screens';
import { fromApi, loadAssessment, type ApiAssessment } from '@/features/bridge/assessment';
import { useForgetPlanCopy } from '@/features/bridge/plan-data';
import { useGoals } from '@/features/goals/data/goals';
import { depositGoals } from '@/features/goals/model/goals';
import { reasonLine } from '@/features/reveal/model/copy';
import { REVEAL } from '@/features/reveal/strings';
import { useLiveOutbox, useTrackerSummary } from '@/features/spends/data/hooks';
import { everyPage } from '@/features/spends/data/pages';
import { memoryCache, useRemote, type RemoteCache } from '@/features/spends/data/remote';
import { statementsPage, useMe } from '@/features/you/data/account';
import { usePendingCoins, usePendingStreak } from '@/features/rewards/data/pending';
import type { CoinBalance, Streak } from '@/features/rewards/model/rewards';
import { dayOfCycle, istToday } from '@/features/spends/model/dates';
import { SPENDS } from '@/features/spends/strings';
import { AddSheet, type AddChoice } from '@/features/spends/ui/AddSheet';
import { MoneyCard } from '@/features/spends/ui/MoneyCard';
import { useDateLabels } from '@/features/spends/ui/labels';
import { showNotSaved } from '@/features/spends/ui/not-saved';

import { bridgeCard } from './model/bridge';
import { pickContextCard } from './model/context-card';
import {
  declineReminders,
  markPromptDone,
  markPromptDue,
  inviteCardSeen,
  levelDownSeen,
  markInviteCardSeen,
  markLevelDownSeen,
  markReadOpened,
  markStatementSuggestionShown,
  promptDue,
  readOpened,
  remindersMoment,
  statementSuggestionShown,
  type Moment,
} from './model/prompts';
import { turnOnReminders } from './model/reminders';
import { loadVisit, saveVisit, whatChanged, type Visit } from './model/what-changed';
import { insightText } from './model/insight';
import { isOffline, keepSavedPlan, savePendingPlan } from './model/save-plan';
import { firstName, greetingPart } from './model/setup';
import { LOOKBACK_DAYS, statementSuggestionDue } from './model/statement-suggestion';
import { HOME } from './strings';
import { AnalyticsSheet } from './ui/AnalyticsSheet';
import { CoinPill } from './ui/CoinPill';
import { LevelCard } from './ui/LevelCard';
import { NoSpendChip } from './ui/NoSpendChip';
import { RemindersSheet } from './ui/RemindersSheet';
import { StreakChip } from './ui/StreakChip';

const IST_OFFSET_MS = 5.5 * 3_600_000;
/** The last level, so its card stays when the phone is offline (PRD §3.2 "Cached content"). */
const assessmentCache = memoryCache<ApiAssessment | null>('home:assessment');

type PlanSave =
  | { kind: 'idle' }
  | { kind: 'confirm'; baseVersion: number }
  | { kind: 'failed'; offline: boolean; error: ErrorShown };

const IDLE: PlanSave = { kind: 'idle' };

/** Saves the finished quiz draft once per visit; opens P-Setup after a save if setup isn't done. */
function usePendingPlan(onSaved: () => void) {
  const { status, api } = useSession();
  const [state, setState] = useState<PlanSave>(IDLE);
  const forgetPlanCopy = useForgetPlanCopy();
  const running = useRef(false);
  const saved = useRef(onSaved);
  useEffect(() => {
    saved.current = onSaved;
  });

  const run = useCallback(
    async (replace?: { baseVersion: number }) => {
      if (status !== 'signedIn' || running.current) return;
      running.current = true;
      try {
        const outcome = await savePendingPlan(api, replace);
        if (outcome.kind === 'confirm') setState(outcome);
        else {
          setState(IDLE);
          if (outcome.kind === 'saved') {
            forgetPlanCopy();
            saved.current();
          }
        }
      } catch (e) {
        const offline = isOffline(e);
        setState({ kind: 'failed', offline, error: offline ? NETWORK_ERROR : errorShownOf(e) });
      } finally {
        running.current = false;
      }
    },
    [status, api, forgetPlanCopy],
  );

  useFocusEffect(
    useCallback(() => {
      void run();
    }, [run]),
  );

  const keep = useCallback(async () => {
    await keepSavedPlan();
    setState(IDLE);
  }, []);
  return { state, retry: () => run(), replace: run, keep };
}

export function HomeScreen({ now = Date.now }: { now?: () => number }) {
  const { t } = useTranslation(HOME);
  const { t: ts } = useTranslation(SPENDS);
  const { t: tr } = useTranslation(REVEAL);
  const labels = useDateLabels();
  const { api, userId } = useSession();
  const stableOutbox = useOutbox();
  const outbox = useLiveOutbox(stableOutbox);
  const { state: summary, refresh } = useTrackerSummary(stableOutbox);
  const [adding, setAdding] = useState(false);
  // A sheet is a native modal, so it would cover a screen opened over Home by a link. The user opened
  // this one, so it closes for good; Home's own prompts below come back instead.
  useFocusEffect(useCallback(() => () => setAdding(false), []));
  const goals = useGoals().state;
  const focused = useIsFocused();
  // The tabs stay mounted: the money card and add bar render only while Home is the tab, so P-Spends'
  // copy of the card is the only one there. Under a sheet they stay: focus goes back to them.
  const selected = useTabSelected('index');

  const me = useMe().state;
  // The pills keep the last values when a refresh fails (PRD §3.2 "Cached content").
  const coins = useRemote(
    'home:coins',
    (c) => unwrap(c.GET('/coins')),
    useKept<CoinBalance>('coins', userId),
  ).state;
  const streak = useRemote(
    'home:streak',
    (c) => unwrap(c.GET('/streak')),
    useKept<Streak>('streak', userId),
  ).state;
  // "+N pending" as P-Rewards shows it (PRD §6.2 row 2; offline-sync §10).
  const pendingCoins = usePendingCoins(
    coins.kind === 'ready' ? coins.data : null,
    streak.kind === 'ready' ? streak.data : null,
    now,
  );
  // Today saved on this phone but not yet counted by the server: the guess, marked as syncing.
  const shownStreak = usePendingStreak(streak.kind === 'ready' ? streak.data : null, now);
  const insight = useRemote('home:insight', (c) => unwrap(c.GET('/insights/today'))).state;
  // The bridge card (PRD §6.2 row 7): the latest assessment, or the no-quiz bridge on the skip path.
  const assessment = useRemote('home:assessment', loadAssessment, assessmentCache);
  const quiz = useRemote('home:quiz', async (c) => {
    try {
      await unwrap(c.GET('/profile/financial'));
      return true;
    } catch (e) {
      if (e instanceof ApiError && e.code === 'quiz_not_taken') return false;
      throw e;
    }
  });

  const afterSave = useCallback(async () => {
    quiz.refresh();
    assessment.refresh();
    try {
      await unwrap(api.GET('/tracker/profile'));
    } catch (e) {
      if (e instanceof ApiError && e.code === 'tracker_not_set_up') router.push('/setup');
    }
  }, [api, quiz, assessment]);
  const plan = usePendingPlan(afterSave);
  useErrorShown(plan.state.kind === 'failed' ? plan.state.error : null);

  const nowMs = now();
  const today = istToday(nowMs);
  const cycle = summary.kind === 'ready' ? summary.summary.cycle : null;
  const from: LocalDate = cycle ? localDate(cycle.start) : today;
  const entries = outbox?.listEntries({ from, to: today }) ?? [];
  const cycleDay = cycle ? dayOfCycle(from, today) : null;
  useEffect(() => setCommonProperties({ cycle_day: cycleDay }), [cycleDay]);
  const setUp = summary.kind === 'ready' || summary.kind === 'offline' || summary.kind === 'error';
  const offline = summary.kind === 'offline' || (summary.kind === 'ready' && summary.offline);
  const todayEmpty =
    outbox !== null &&
    outbox.listEntries({ from: today, to: today }).length === 0 &&
    !outbox.isNoSpendMarked(today);

  const part = greetingPart(new Date(nowMs + IST_OFFSET_MS).getUTCHours());
  const name = me.kind === 'ready' ? firstName(me.data.name) : null;
  const greeting = name ? t(`home.${part}`, { name }) : t(`home.${part}NoName`);

  const line =
    insight.kind === 'ready' && insight.data.insight
      ? insightText(insight.data.insight, {
          t: (k, v) => String(t(k as never, v as never)),
          category: (id) => String(ts(`categories.${id}` as never)),
          day: (iso) => labels.day(localDate(iso), today),
          inr: (p) => formatInr(paise(p)),
        })
      : null;

  const coinsNow = coins.kind === 'ready' ? coins.data.balance : null;
  const streakNow = streak.kind === 'ready' ? streak.data.current : null;
  const prevVisit = useLastVisit(
    userId && outbox
      ? {
          userId,
          day: today,
          coins: coinsNow,
          streak: streakNow,
          pendingIds: entries
            .filter((e) => e.type === 'expense' && e.syncState === 'pending')
            .map((e) => e.id),
        }
      : null,
  );
  const changes =
    userId && prevVisit
      ? whatChanged(
          prevVisit,
          { userId, coins: coinsNow, streak: streakNow },
          today,
          (id) => outbox?.getEntry(id)?.syncState === 'synced',
        )
      : null;
  const changedLine = changes
    ? t(`whatChanged.${changes.since}`, {
        items: [
          changes.synced > 0 ? t('whatChanged.synced', { count: changes.synced }) : null,
          changes.streak !== null ? t('home.streak', { count: changes.streak }) : null,
          changes.coins !== null ? t('whatChanged.coins', { count: changes.coins }) : null,
        ]
          .filter((x) => x !== null)
          .join(t('whatChanged.separator')),
      })
    : null;

  // One-time moments are per account, so a new phone doesn't repeat them (PRD §14.1 rule 5).
  const moments = useRemote('home:moments', (c) => unwrap(c.GET('/me/moments'))).state;
  const seen = moments.kind === 'ready' ? moments.data.seen : null;
  const analytics = useAnalyticsCard(userId, seen);
  const firstSpend = useFirstSpend(
    userId,
    stableOutbox,
    { from, to: today },
    t('firstSpend.saved'),
  );
  const reminders = useRemindersPrime(userId, seen);
  const coach = firstSpend.due && setUp && selected && !analytics.open;

  const reads = useRemote('home:reads', (c) => unwrap(c.GET('/insights/monthly-reads'))).state;
  const checkin = useRemote('home:checkin', (c) => unwrap(c.GET('/checkins/current'))).state;
  const latest = assessment.state.kind === 'ready' ? assessment.state.data : null;
  const latestRead = reads.kind === 'ready' ? (reads.data.reads[0] ?? null) : null;
  const shownLevelDown = useFocusSnapshot(() => (userId ? levelDownSeen(userId) : undefined));
  const shownInvite = useFocusSnapshot(() => (userId ? inviteCardSeen(userId) : undefined));
  // Everything above the statement suggestion has answered (or failed), so the suggestion never
  // flashes up, and uses its 30 days, before a higher card arrives.
  const higherCardsKnown = [reads, checkin, streak, moments, assessment.state].every(
    (s) => s.kind !== 'loading',
  );
  const suggestion = useStatementSuggestion(userId, outbox, today);
  const context = pickContextCard({
    nowMs,
    latestRead: latestRead && {
      cycleStart: latestRead.cycle.start,
      createdAt: latestRead.createdAt,
    },
    readOpened: !!userId && !!latestRead && readOpened(userId, latestRead.cycle.start),
    checkin: checkin.kind === 'ready' ? checkin.data.checkin : null,
    streak: streak.kind === 'ready' ? streak.data : null,
    levelDown:
      !!latest?.previousIdentity &&
      IDENTITY_KEYS.indexOf(latest.previousIdentity) > IDENTITY_KEYS.indexOf(latest.identity) &&
      shownLevelDown !== latest.id,
    freezeIntroSeen: seen ? seen.includes('freeze_intro') : null,
    inviteDue: !!seen?.includes('invite_prompt') && shownInvite === false,
    statementDue: higherCardsKnown && suggestion.due,
  });
  // Once per visit: the day is recorded just below, so from then on it differs from the one this
  // visit started with. Before that effect, which records it.
  useEffect(() => {
    if (context?.kind !== 'statement' || !focused || !userId) return;
    if ((statementSuggestionShown(userId) ?? null) === suggestion.lastShown)
      track('statement_suggestion_shown');
  }, [context?.kind, focused, userId, suggestion.lastShown]);
  // Seen once: recorded while shown; this visit keeps showing it.
  useEffect(() => {
    if (context?.kind === 'levelDown' && userId && latest) markLevelDownSeen(userId, latest.id);
    if (context?.kind === 'freezeIntro') recordMoment(api, 'freeze_intro');
    if (context?.kind === 'invite' && userId) markInviteCardSeen(userId);
    if (context?.kind === 'statement' && userId) markStatementSuggestionShown(userId, today);
  }, [context?.kind, userId, latest, api, today]);

  const bridge = assessment.state.kind === 'ready' ? bridgeCard(tr, assessment.state.data) : null;

  function choose(choice: AddChoice) {
    setAdding(false);
    if (choice === 'spend') router.push('/entry/new?type=expense');
    else if (choice === 'income') router.push('/entry/new?type=income');
    else if (choice === 'investment') router.push('/entry/new?type=investment');
    else if (choice === 'many') router.push('/voice');
    else if (choice === 'balance') router.push('/balance');
    else if (choice === 'statement') router.push('/statement/upload?from=add_sheet');
    // A second quick tap finds the day already marked.
    else if (choice === 'noSpend' && outbox && !outbox.isNoSpendMarked(today)) {
      try {
        outbox.markNoSpend(today);
      } catch {
        return showNotSaved();
      }
      track('no_spend_marked');
      track('entry_added', {
        type: 'no_spend',
        category: null,
        source: 'manual',
        offline,
        backdated: false,
      });
      haptic('spendSaved');
      showToast(ts('addSheet.noSpendSaved'));
    }
  }

  return (
    <View style={styles.fill}>
      <Screen>
        <OfflineBanner tab="home" />
        <Text variant="title1" accessibilityRole="header" testID="home-greeting">
          {greeting}
        </Text>
        <View style={styles.chips}>
          {coins.kind === 'ready' ? (
            <CoinPill
              balance={coins.data.balance}
              pending={pendingCoins}
              onPress={() => router.push('/rewards')}
            />
          ) : null}
          {shownStreak && streak.kind === 'ready' ? (
            <StreakChip
              streak={shownStreak}
              freezesHeld={streak.data.freezesHeld}
              onPress={() => router.push('/rewards/streak')}
            />
          ) : null}
        </View>

        {changedLine ? (
          <Text variant="subhead" color="text.2" testID="home-what-changed">
            {changedLine}
          </Text>
        ) : null}

        {plan.state.kind === 'failed' ? (
          <Card testID="home-plan-failed">
            <StatusText text={t(plan.state.offline ? 'savePlan.offline' : 'savePlan.error')} />
            <Button variant="secondary" label={t('savePlan.retry')} onPress={plan.retry} />
          </Card>
        ) : null}

        {summary.kind === 'notSetUp' ? (
          <Card testID="home-not-set-up">
            <Text variant="title3">{t('home.notSetUpTitle')}</Text>
            <Button label={t('home.setUp')} onPress={() => router.push('/setup')} />
          </Card>
        ) : selected ? (
          <MoneyCard
            state={summary}
            entries={entries}
            today={today}
            now={nowMs}
            onRetry={refresh}
            onOpen={() => router.push('/spends')}
          />
        ) : null}
        {coach ? (
          <Card testID="home-first-spend">
            <Text variant="subhead" color="text.2">
              {t('firstSpend.title')}
            </Text>
            <Button
              variant="secondary"
              label={t('firstSpend.example')}
              accessibilityLabel={t('firstSpend.exampleA11y')}
              onPress={() =>
                router.push({ pathname: '/voice', params: { text: t('firstSpend.example') } })
              }
              testID="home-first-spend-try"
            />
            <Button
              variant="text"
              label={t('firstSpend.skip')}
              onPress={firstSpend.skip}
              testID="home-first-spend-skip"
            />
          </Card>
        ) : null}
        {setUp && selected ? (
          <VoiceInputBar
            label={ts('addBar.label')}
            placeholder={ts('addBar.placeholder')}
            addLabel={ts('addBar.addA11y')}
            onSubmitText={(text) => router.push({ pathname: '/voice', params: { text } })}
            onAdd={() => setAdding(true)}
          />
        ) : null}
        {setUp && selected && todayEmpty ? <NoSpendChip onPress={() => choose('noSpend')} /> : null}

        {bridge ? (
          <LevelCard card={bridge} paused={!focused} onOpen={() => router.push('/level')} />
        ) : null}

        {quiz.state.kind === 'ready' && !quiz.state.data ? (
          <Card testID="home-find-level">
            <Text variant="title3">{t('home.findLevelTitle')}</Text>
            <Text variant="body" color="text.2">
              {t('home.findLevelBody')}
            </Text>
            <Button
              testID="home-find-level-start"
              label={t('home.findLevel')}
              onPress={() => router.push('/quiz')}
            />
          </Card>
        ) : null}

        {context ? (
          <Card testID={`home-context-${context.kind}`}>
            {context.kind === 'monthlyRead' ? (
              <>
                <Text variant="body">{t('context.monthlyRead')}</Text>
                <Button
                  label={t('context.open')}
                  onPress={() => {
                    if (userId) markReadOpened(userId, context.cycleStart);
                    router.push('/monthly-read');
                  }}
                  testID="home-monthly-read-open"
                />
              </>
            ) : context.kind === 'checkin' ? (
              <>
                <Text variant="body">{t('context.checkin')}</Text>
                <Button
                  label={t('context.start')}
                  onPress={() => router.push('/check-in')}
                  testID="home-checkin-start"
                />
              </>
            ) : context.kind === 'freshStart' ? (
              <Text variant="body">{t('context.freshStart')}</Text>
            ) : context.kind === 'levelDown' && latest ? (
              <>
                <Text variant="title3">
                  {t('context.levelDown', { identity: IDENTITIES[latest.identity].name })}
                </Text>
                <Text variant="body">{reasonLine(tr, fromApi(latest)).text}</Text>
                <Text variant="body" color="text.2">
                  {t('context.wayBack')}
                </Text>
              </>
            ) : context.kind === 'invite' ? (
              <>
                <Text variant="body">{t('context.invite')}</Text>
                <Button
                  variant="secondary"
                  label={t('context.inviteFriends')}
                  onPress={() => router.push('/invite')}
                  testID="home-invite"
                />
              </>
            ) : context.kind === 'statement' ? (
              <>
                <Text variant="body">{t('context.statement')}</Text>
                <Button
                  variant="secondary"
                  label={t('context.uploadStatement')}
                  onPress={() => {
                    track('statement_suggestion_tapped');
                    router.push('/statement/upload?from=suggestion');
                  }}
                  testID="home-statement-upload"
                />
                <Button
                  variant="text"
                  label={t('context.notNow')}
                  onPress={() => {
                    track('statement_suggestion_dismissed');
                    suggestion.dismiss();
                  }}
                  testID="home-statement-not-now"
                />
              </>
            ) : (
              <>
                <Text variant="body">{t('context.freezeIntro', { count: FREEZE.costCoins })}</Text>
                <Button
                  variant="secondary"
                  label={t('context.getFreeze')}
                  onPress={() => router.push('/rewards/freeze?from=home_card')}
                  testID="home-freeze-get"
                />
              </>
            )}
          </Card>
        ) : line ? (
          // screens.md P-Insights: entered from the Home insight card.
          <Card
            accessibilityLabel={`${t('home.insightTitle')}. ${line}`}
            onPress={() => router.push('/spends?view=insights')}
            testID="home-insight"
          >
            <Text variant="subhead" color="text.2">
              {t('home.insightTitle')}
            </Text>
            <Text variant="body">{line}</Text>
          </Card>
        ) : null}
      </Screen>
      <AddSheet
        visible={adding}
        onClose={() => setAdding(false)}
        onChoose={choose}
        canMarkNoSpend={todayEmpty}
        canAddInvestment
        offline={offline}
        goals={goals.kind === 'ready' ? depositGoals(goals.data) : []}
        onChooseGoal={(id) => {
          setAdding(false);
          router.push(`/goals/${id}/deposit`);
        }}
      />
      {/* Only while Home is on screen: a sheet is a native modal, so it would cover a screen opened
          over Home by a link. It's back when Home is. */}
      <AnalyticsSheet
        visible={focused && analytics.open && plan.state.kind !== 'confirm'}
        busy={analytics.busy}
        onAllow={() => void analytics.allow(() => showToast(t('analytics.offline')))}
        onNotNow={analytics.notNow}
      />
      <RemindersSheet
        visible={focused && reminders.open && !analytics.open && plan.state.kind !== 'confirm'}
        busy={reminders.busy}
        onTurnOn={() =>
          void reminders.turnOn((offline) =>
            showToast(t(offline ? 'reminders.offline' : 'reminders.error')),
          )
        }
        onNotNow={reminders.notNow}
      />
      <ConfirmSheet
        visible={focused && plan.state.kind === 'confirm'}
        title={t('savePlan.confirmTitle')}
        body={t('savePlan.confirmBody')}
        cancelLabel={t('savePlan.confirmKeep')}
        confirmLabel={t('savePlan.confirmUse')}
        onCancel={plan.keep}
        onConfirm={() => {
          if (plan.state.kind === 'confirm')
            void plan.replace({ baseVersion: plan.state.baseVersion });
        }}
        testID="home-replace-plan"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  // Wraps at large text sizes; 8 between rows keeps the pills' 48 targets apart.
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});

function keptValue<T>(): RemoteCache<T> {
  let kept: T | undefined;
  return { read: () => kept, save: (value) => void (kept = value) };
}

/**
 * The last loaded value, for this user only. Kept as the outbox's snapshot (the user's own database,
 * which sync also fills), so a cold start offline still shows it (offline-sync.md §1); in memory
 * until the outbox is open.
 */
function useKept<T>(key: 'coins' | 'streak', userId: string | null): RemoteCache<T> {
  const outbox = useOutbox();
  return useMemo(
    () =>
      outbox
        ? {
            read: () => outbox.snapshot<T>(key)?.value,
            save: (value: T) => outbox.saveSnapshot(key, value),
          }
        : keptValue<T>(),
    // A new user starts with nothing kept.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [outbox, key, userId],
  );
}

/**
 * I06: the visit before this one, read when Home comes into view; this visit is saved when Home
 * leaves the screen or the app goes to the background, so the next visit compares against it.
 */
function useLastVisit(current: Visit | null): Visit | null {
  const [prev, setPrev] = useState<Visit | null>(null);
  const latest = useRef(current);
  useEffect(() => {
    latest.current = current;
  });
  const save = useCallback(() => {
    if (latest.current) saveVisit(latest.current);
  }, []);
  useFocusEffect(
    useCallback(() => {
      setPrev(loadVisit());
      const sub = AppState.addEventListener('change', (s) => {
        if (s === 'background') save();
      });
      return () => {
        sub.remove();
        save();
      };
    }, [save]),
  );
  return prev;
}

/**
 * P-AnalyticsCard (PRD §5.6): once, on the Home visit after setup. Allow needs the server to record
 * the consent; when it can't (offline), the card stays due and comes back on the next open.
 */
function useAnalyticsCard(userId: string | null, seen: readonly string[] | null) {
  const { api } = useSession();
  const { analyticsAllowed, setAnalyticsAllowed } = useTelemetry();
  const seenElsewhere = !!seen?.includes('analytics_card');
  useEffect(() => {
    if (userId && seenElsewhere) markPromptDone(userId, 'analyticsCard');
  }, [userId, seenElsewhere]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  useFocusEffect(
    useCallback(() => {
      if (!userId || !promptDue(userId, 'analyticsCard')) return;
      if (analyticsAllowed) markPromptDone(userId, 'analyticsCard');
      else setOpen(true);
    }, [userId, analyticsAllowed]),
  );
  const allow = async (onFailed: () => void) => {
    if (!userId) return;
    setBusy(true);
    try {
      await setAnalyticsAllowed(true);
      markPromptDone(userId, 'analyticsCard');
      recordMoment(api, 'analytics_card');
    } catch {
      onFailed();
    } finally {
      setBusy(false);
      setOpen(false);
    }
  };
  const notNow = () => {
    if (userId) markPromptDone(userId, 'analyticsCard');
    recordMoment(api, 'analytics_card');
    setOpen(false);
  };
  return { open: open && !seenElsewhere, busy, allow, notNow };
}

/**
 * P-FirstSpend (PRD §6.4): due after setup until the first spend is saved or Skip is tapped. A spend
 * added while it's due (from the example, the add bar or the add sheet) celebrates the habit, not
 * the spend, then makes the reminders pre-prompt due (P-NotifPrime, plan §4 stage 5). Works offline:
 * it watches the entries on this phone, not the server. Spends already there when it came up (e.g.
 * applied from a statement) don't count.
 */
function useFirstSpend(
  userId: string | null,
  outbox: Outbox | null,
  range: { from: string; to: string },
  message: string,
) {
  const [due, setDue] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setDue(!!userId && promptDue(userId, 'firstSpend'));
    }, [userId]),
  );
  const { from, to } = range;
  useEffect(() => {
    if (!due || !userId || !outbox) return;
    const spends = () => outbox.listEntries({ from, to }).filter((e) => e.type === 'expense');
    const before = new Set(spends().map((e) => e.id));
    return outbox.subscribe(() => {
      const fresh = spends().find((e) => !before.has(e.id));
      if (!fresh) return;
      markPromptDone(userId, 'firstSpend');
      markPromptDue(userId, 'notifPrime');
      track('first_spend_guided', {
        method: fresh.source === 'voice' || fresh.source === 'text' ? fresh.source : 'manual',
      });
      setDue(false);
      // After the saving screen's own "Saved" toast (same tick), so this one is what shows.
      queueMicrotask(() => showToast(message));
    });
  }, [due, userId, outbox, from, to, message]);
  const skip = () => {
    if (userId) markPromptDone(userId, 'firstSpend');
    setDue(false);
  };
  return { due, skip };
}

/**
 * P-NotifPrime (PRD §6.5): due after the first spend. Turn on records the consent, then asks the
 * OS; whatever the OS answer, it's done (P-Reminders handles "off in phone settings"). When the
 * consent can't be saved it stays due. Not now: offered once more after the first weekly check-in.
 */
function useRemindersPrime(userId: string | null, seen: readonly string[] | null) {
  const { t } = useTranslation(HOME);
  const { api } = useSession();
  const moment = userId ? remindersMoment(userId) : 'reminders_prompt';
  const seenElsewhere = !!seen?.includes(moment);
  useEffect(() => {
    if (userId && seenElsewhere) markPromptDone(userId, 'notifPrime');
  }, [userId, seenElsewhere]);
  const { config } = useAppConfig();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  useFocusEffect(
    useCallback(() => {
      if (userId && promptDue(userId, 'notifPrime')) setOpen(true);
    }, [userId]),
  );
  const turnOn = async (onFailed: (offline: boolean) => void) => {
    if (!userId) return;
    // No notice version yet means /config hasn't loaded this launch: treated as offline.
    const version = consentVersion(config, 'reminders');
    if (!version) {
      onFailed(true);
      setOpen(false);
      return;
    }
    setBusy(true);
    try {
      await turnOnReminders(
        api,
        version,
        t('reminders.channel'),
        moment === 'reminders_prompt' ? 'first_spend' : 'day7',
      );
      markPromptDone(userId, 'notifPrime');
      recordMoment(api, moment);
    } catch (e) {
      if (e instanceof ApiError) onFailed(isOffline(e));
      else {
        markPromptDone(userId, 'notifPrime'); // the consent is saved; the OS step failed
        recordMoment(api, moment);
      }
    } finally {
      setBusy(false);
      setOpen(false);
    }
  };
  const notNow = () => {
    if (userId) declineReminders(userId);
    recordMoment(api, moment);
    setOpen(false);
  };
  return { open: open && !seenElsewhere, busy, turnOn, notNow };
}

/**
 * I05: whether the statement suggestion is due (conflict-log 89), judged against the day it was last
 * shown when Home came into view, so it stays for the visit it first shows in.
 *
 * PROPOSED: a "No spend today" mark counts as an entry, as it does for the streak (engine-spec §12);
 * a statement already uploaded hides the card (journeys NR3), unless reading it failed; and it isn't
 * shown until the tracker's start, the uploads and a first sync of the entries are known.
 */
function useStatementSuggestion(userId: string | null, outbox: Outbox | null, today: LocalDate) {
  const tracker = useRemote('home:tracker', (c) => unwrap(c.GET('/tracker/profile'))).state;
  const uploads = useRemote('home:statements', (c) =>
    everyPage((cursor) => statementsPage(c, cursor)),
  ).state;
  // Undefined until Home has come into view; null when never shown.
  const lastShown = useFocusSnapshot(() =>
    userId ? (statementSuggestionShown(userId) ?? null) : undefined,
  );
  const [dismissed, setDismissed] = useState(false);
  const dismiss = () => setDismissed(true);

  if (
    dismissed ||
    lastShown === undefined ||
    tracker.kind !== 'ready' ||
    uploads.kind !== 'ready' ||
    uploads.data.some((s) => s.status !== 'failed') ||
    !outbox ||
    outbox.status().lastSyncedAt === null
  )
    return { due: false, dismiss, lastShown };

  const days = Array.from({ length: LOOKBACK_DAYS }, (_, i) => addDays(today, -i));
  const loggedDays = days.filter(
    (day) => outbox.isNoSpendMarked(day) || outbox.listEntries({ from: day, to: day }).length > 0,
  ).length;
  const due = statementSuggestionDue({
    today,
    trackingSince: localDate(tracker.data.trackingSince),
    loggedDays,
    lastShown: lastShown === null ? null : localDate(lastShown),
  });
  return { due, dismiss, lastShown };
}

/** Records a one-time moment for the account; best effort (the phone's own flag already holds it). */
function recordMoment(api: ApiClient, moment: Moment) {
  void api.PUT('/me/moments/{moment}', { params: { path: { moment } } }).catch(() => undefined);
}

/** A value read when Home comes into view and kept for the visit. */
function useFocusSnapshot<T>(read: () => T): T | undefined {
  const [value, setValue] = useState<T>();
  const reader = useRef(read);
  useEffect(() => {
    reader.current = read;
  });
  useFocusEffect(
    useCallback(() => {
      setValue(reader.current());
    }, []),
  );
  return value;
}
