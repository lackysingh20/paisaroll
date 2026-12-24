import { haptic, showToast } from '@paisaroll/ui';
import { Redirect, router, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useOutbox } from '@/core/outbox';
import { track } from '@/core/telemetry/analytics';
import { useGoals } from '@/features/goals/data/goals';
import { depositGoals } from '@/features/goals/model/goals';
import { useLiveOutbox, useTrackerSummary } from '@/features/spends/data/hooks';
import { istToday } from '@/features/spends/model/dates';
import { SPENDS } from '@/features/spends/strings';
import { AddSheet, type AddChoice } from '@/features/spends/ui/AddSheet';
import { showNotSaved } from '@/features/spends/ui/not-saved';

const SCREENS: Record<Exclude<AddChoice, 'noSpend'>, Href> = {
  spend: '/entry/new?type=expense',
  many: '/voice',
  income: '/entry/new?type=income',
  investment: '/entry/new?type=investment',
  balance: '/balance',
  statement: '/statement/upload?from=add_sheet',
};

function close() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

/**
 * P-AddSheet as a route (screens.md §5 `/add`), for the daily reminder's link (notifications.md
 * N12). Same rows and choices as the sheet on Home and P-Spends, which open their own copy. Without
 * a tracker there is nothing to add to, so it goes Home, where setup is (PRD §6.19).
 */
export default function Add() {
  const { t } = useTranslation(SPENDS);
  const stableOutbox = useOutbox();
  const outbox = useLiveOutbox(stableOutbox);
  const { state } = useTrackerSummary(stableOutbox);
  const goals = useGoals().state;
  const [today] = useState(() => istToday(Date.now()));
  // The sheet animates out first; the route leaves only once it has gone (AddSheet runs the choice
  // then, or calls onDismissed), so a choice isn't lost when the route closes.
  const [visible, setVisible] = useState(true);

  if (state.kind === 'notSetUp') return <Redirect href="/home" />;
  // The tabs show underneath meanwhile.
  if (state.kind === 'loading' || !outbox) return null;

  const offline = state.kind === 'offline' || (state.kind === 'ready' && state.offline);
  const todayEmpty =
    outbox.listEntries({ from: today, to: today }).length === 0 && !outbox.isNoSpendMarked(today);

  function choose(choice: AddChoice) {
    if (choice !== 'noSpend') return router.replace(SCREENS[choice]);
    try {
      outbox?.markNoSpend(today);
    } catch {
      showNotSaved();
      return close();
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
    showToast(t('addSheet.noSpendSaved'));
    close();
  }

  return (
    <AddSheet
      visible={visible}
      onClose={() => setVisible(false)}
      onDismissed={close}
      onChoose={choose}
      canMarkNoSpend={todayEmpty}
      canAddInvestment
      offline={offline}
      goals={goals.kind === 'ready' ? depositGoals(goals.data) : []}
      onChooseGoal={(id) => router.replace(`/goals/${id}/deposit`)}
    />
  );
}
