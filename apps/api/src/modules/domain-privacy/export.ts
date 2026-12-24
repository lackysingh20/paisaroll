import { schema } from '@paisaroll/db';
import { IDENTITIES } from '@paisaroll/engine';
import { asc, eq, getTableName, inArray, or } from 'drizzle-orm';
import type { DbOrTx } from '../../core/db';

const s = schema;

/**
 * PROPOSED (product and counsel to approve the words): the assessment explained in words, in
 * place of the score (retention.md §8; dpdp.md L7).
 */
export const LEVEL_EXPLAINED =
  'Your money level comes from your quiz answers. We look at five things: whether your essential ' +
  'spending fits your salary, whether you and your family have health cover, whether you have term ' +
  'cover, how your emergency savings compare with six months of salary, and how much of your ' +
  'salary you invest. We also check whether your lifestyle spending fits your plan. Some ' +
  'situations set the highest level you can reach for now, for example when your basic living ' +
  'costs are more than your salary. Answers marked "Not sure" make your level provisional until ' +
  'you update them. Your income alone never decides your level.';

/** WS6 tables erased at deletion but not in the file, and why. */
export const DOMAIN_NOT_EXPORTED: Record<string, string> = {
  sync_events: 'Delivery receipts for entries, which are in the file themselves',
};

const iso = (d: Date | null) => (d ? d.toISOString() : null);

/**
 * WS6's part of the data export file (retention.md §8; dpdp.md D17): the user's domain data, one
 * section per area. Every field is chosen here by name, never copied from a whole row, so a column
 * added later stays out until someone decides it belongs. Never included: the internal score,
 * weights, thresholds or plank counts (`assessments.internal`; product rule 1, dpdp.md L7), or the
 * money-type proof. Referrals give no detail of the other person.
 */
export async function exportUserDomainData(db: DbOrTx, userId: string) {
  const [
    profiles,
    assessments,
    plans,
    tracker,
    balances,
    entries,
    noSpend,
    remaps,
    goals,
    deposits,
    bills,
    statements,
    coins,
    freezes,
    themes,
    streak,
    streakDays,
    badges,
    checkins,
    summaries,
    prefs,
    notifications,
    insights,
  ] = await Promise.all([
    db
      .select()
      .from(s.financialProfiles)
      .where(eq(s.financialProfiles.userId, userId))
      .orderBy(asc(s.financialProfiles.version)),
    db
      .select()
      .from(s.assessments)
      .where(eq(s.assessments.userId, userId))
      .orderBy(asc(s.assessments.createdAt)),
    db
      .select()
      .from(s.monthlyPlans)
      .where(eq(s.monthlyPlans.userId, userId))
      .orderBy(asc(s.monthlyPlans.cycleStart)),
    db.select().from(s.trackerProfiles).where(eq(s.trackerProfiles.userId, userId)),
    db
      .select()
      .from(s.balanceUpdates)
      .where(eq(s.balanceUpdates.userId, userId))
      .orderBy(asc(s.balanceUpdates.at)),
    db
      .select()
      .from(s.entries)
      .where(eq(s.entries.userId, userId))
      .orderBy(asc(s.entries.entryDate), asc(s.entries.occurredAt)),
    db
      .select()
      .from(s.noSpendDays)
      .where(eq(s.noSpendDays.userId, userId))
      .orderBy(asc(s.noSpendDays.day)),
    db.select().from(s.categoryRemaps).where(eq(s.categoryRemaps.userId, userId)),
    db.select().from(s.goals).where(eq(s.goals.userId, userId)).orderBy(asc(s.goals.createdAt)),
    db
      .select()
      .from(s.goalDeposits)
      .where(eq(s.goalDeposits.userId, userId))
      .orderBy(asc(s.goalDeposits.depositDate)),
    db.select().from(s.bills).where(eq(s.bills.userId, userId)).orderBy(asc(s.bills.createdAt)),
    db
      .select()
      .from(s.statements)
      .where(eq(s.statements.userId, userId))
      .orderBy(asc(s.statements.uploadedAt)),
    db
      .select()
      .from(s.coinLedger)
      .where(eq(s.coinLedger.userId, userId))
      .orderBy(asc(s.coinLedger.createdAt)),
    db
      .select()
      .from(s.streakFreezes)
      .where(eq(s.streakFreezes.userId, userId))
      .orderBy(asc(s.streakFreezes.purchasedAt)),
    db.select().from(s.userThemes).where(eq(s.userThemes.userId, userId)),
    db.select().from(s.streaks).where(eq(s.streaks.userId, userId)),
    db
      .select()
      .from(s.streakDays)
      .where(eq(s.streakDays.userId, userId))
      .orderBy(asc(s.streakDays.day)),
    db
      .select()
      .from(s.userBadges)
      .where(eq(s.userBadges.userId, userId))
      .orderBy(asc(s.userBadges.earnedAt)),
    db
      .select()
      .from(s.weeklyCheckins)
      .where(eq(s.weeklyCheckins.userId, userId))
      .orderBy(asc(s.weeklyCheckins.weekEnding)),
    db
      .select()
      .from(s.monthlySummaries)
      .where(eq(s.monthlySummaries.userId, userId))
      .orderBy(asc(s.monthlySummaries.cycleStart)),
    db.select().from(s.notificationPrefs).where(eq(s.notificationPrefs.userId, userId)),
    db
      .select()
      .from(s.notifications)
      .where(eq(s.notifications.userId, userId))
      .orderBy(asc(s.notifications.scheduledFor)),
    db
      .select()
      .from(s.insightImpressions)
      .where(eq(s.insightImpressions.userId, userId))
      .orderBy(asc(s.insightImpressions.shownOn)),
  ]);

  const goalIds = goals.map((g) => g.id);
  const billIds = bills.map((b) => b.id);
  const [milestones, occurrences, referrals] = await Promise.all([
    goalIds.length
      ? db.select().from(s.goalMilestones).where(inArray(s.goalMilestones.goalId, goalIds))
      : [],
    billIds.length
      ? db.select().from(s.billOccurrences).where(inArray(s.billOccurrences.billId, billIds))
      : [],
    db
      .select()
      .from(s.referrals)
      .where(or(eq(s.referrals.referrerId, userId), eq(s.referrals.friendId, userId)))
      .orderBy(asc(s.referrals.createdAt)),
  ]);

  const t = tracker[0];
  const st = streak[0];
  const p = prefs[0];
  const joinedWith = referrals.find((r) => r.friendId === userId);

  return {
    moneyIdentity: {
      howItIsWorkedOut: LEVEL_EXPLAINED,
      history: assessments.map((a) => ({
        at: iso(a.createdAt),
        trigger: a.trigger,
        identity: IDENTITIES[a.identity].name,
        provisional: a.provisional,
        result: a.result,
      })),
    },
    quizAnswers: profiles.map((f) => ({
      version: f.version,
      source: f.source,
      answers: f.answers,
      savedAt: iso(f.createdAt),
    })),
    plans: plans.map((m) => ({
      cycleStart: m.cycleStart,
      cycleEnd: m.cycleEnd,
      status: m.status,
      provisional: m.provisional,
      essentialsPaise: m.essentialsPaise,
      emergencyPaise: m.emergencyPaise,
      lifestylePaise: m.lifestylePaise,
      rollPaise: m.rollPaise,
      investmentPaise: m.investmentPaise,
      deficitPaise: m.deficitPaise,
      emergencyTargetPaise: m.emergencyTargetPaise,
      rollCapPaise: m.rollCapPaise,
      emergencyComplete: m.emergencyComplete,
      extraIncomePaise: m.extraIncomePaise,
      rollOpeningPaise: m.rollOpeningPaise,
      rollContributionPaise: m.rollContributionPaise,
      rollSpentPaise: m.rollSpentPaise,
      rollClosingPaise: m.rollClosingPaise,
      rollExcessPaise: m.rollExcessPaise,
      emergencyOpeningPaise: m.emergencyOpeningPaise,
      emergencyContributionPaise: m.emergencyContributionPaise,
      createdAt: iso(m.createdAt),
    })),
    tracker: t
      ? {
          salaryDay: t.salaryDay,
          nextSalaryDay: t.nextSalaryDay,
          balancePaise: t.balanceBasePaise,
          balanceAt: iso(t.balanceBaseAt),
          outdatedReason: t.outdatedReason,
          trackingSince: t.trackingSince,
          setUpAt: iso(t.setUpAt),
        }
      : null,
    balanceUpdates: balances.map((b) => ({
      amountPaise: b.amountPaise,
      source: b.source,
      at: iso(b.at),
    })),
    entries: entries.map((e) => ({
      id: e.id,
      type: e.type,
      amountPaise: e.amountPaise,
      category: e.category,
      incomeKind: e.incomeKind,
      note: e.note,
      date: e.entryDate,
      source: e.source,
      occurredAt: iso(e.occurredAt),
      deleted: e.deleted,
      deletedAt: iso(e.deletedAt),
      goalId: e.goalId,
      billId: e.billId,
      statementId: e.statementId,
      updatedAt: iso(e.updatedAt),
    })),
    noSpendDays: noSpend.map((n) => ({
      day: n.day,
      cancelledAt: iso(n.cancelledAt),
      createdAt: iso(n.createdAt),
    })),
    categoryChanges: remaps.map((r) => ({
      category: r.category,
      bucket: r.bucket,
      updatedAt: iso(r.updatedAt),
    })),
    goals: goals.map((g) => ({
      id: g.id,
      kind: g.kind,
      tile: g.tile,
      name: g.name,
      targetPaise: g.targetPaise,
      openingPaise: g.openingPaise,
      targetDate: g.targetDate,
      status: g.status,
      createdAt: iso(g.createdAt),
      achievedAt: iso(g.achievedAt),
      deletedAt: iso(g.deletedAt),
      deposits: deposits
        .filter((d) => d.goalId === g.id)
        .map((d) => ({
          amountPaise: d.amountPaise,
          date: d.depositDate,
          createdAt: iso(d.createdAt),
        })),
      milestonesReached: milestones
        .filter((m) => m.goalId === g.id)
        .map((m) => ({ percent: m.percent, reachedAt: iso(m.reachedAt) })),
    })),
    bills: bills.map((b) => ({
      id: b.id,
      name: b.name,
      amountPaise: b.amountPaise,
      dueDay: b.dueDay,
      repeatsMonthly: b.repeatsMonthly,
      category: b.category,
      remind: b.remind,
      source: b.source,
      statementId: b.statementId,
      createdAt: iso(b.createdAt),
      deletedAt: iso(b.deletedAt),
      months: occurrences
        .filter((o) => o.billId === b.id)
        .map((o) => ({
          dueDate: o.dueDate,
          status: o.status,
          settledAt: iso(o.settledAt),
          entryId: o.entryId,
        })),
    })),
    // The audit row (retention.md §3.2): no file and no transactions were ever kept.
    statements: statements.map((x) => ({
      id: x.id,
      bank: x.bank,
      periodFrom: x.periodFrom,
      periodTo: x.periodTo,
      monthsCovered: x.monthsCovered,
      transactionCount: x.transactionCount,
      status: x.status,
      failureCode: x.failureCode,
      pattern: x.pattern,
      uploadedAt: iso(x.uploadedAt),
      fileDeletedAt: iso(x.fileDeletedAt),
      appliedAt: iso(x.appliedAt),
      dataDeletedAt: iso(x.dataDeletedAt),
    })),
    coins: coins.map((c) => ({
      id: c.id,
      type: c.type,
      reason: c.reason,
      coins: c.coins,
      on: c.on,
      expiresOn: c.expiresOn,
      reverses: c.reversesId,
      detail: c.detail,
      createdAt: iso(c.createdAt),
    })),
    streakFreezes: freezes.map((f) => ({
      purchasedAt: iso(f.purchasedAt),
      usedForDay: f.usedForDay,
      returnedAt: iso(f.returnedAt),
    })),
    themes: themes.map((x) => ({
      theme: x.theme,
      selected: x.selected,
      acquiredAt: iso(x.acquiredAt),
    })),
    streak: st ? { current: st.current, best: st.best } : null,
    streakDays: streakDays.map((d) => ({ day: d.day, outcome: d.outcome })),
    badges: badges.map((b) => ({ badge: b.badge, earnedAt: iso(b.earnedAt), for: b.ref })),
    // No friend details (retention.md §8): only how each invite went.
    referrals: {
      joinedWithAnInvite: !!joinedWith,
      invitesSent: referrals
        .filter((r) => r.referrerId === userId)
        .map((r) => ({
          status: r.status,
          attribution: r.attribution,
          createdAt: iso(r.createdAt),
        })),
    },
    weeklyCheckins: checkins.map((w) => ({
      weekEnding: w.weekEnding,
      cards: w.cards,
      completedAt: iso(w.completedAt),
    })),
    monthlyReads: summaries.map((m) => ({
      cycleStart: m.cycleStart,
      cycleEnd: m.cycleEnd,
      spentPaise: m.spentPaise,
      incomePaise: m.incomePaise,
      savedPaise: m.savedPaise,
      rollCarriedPaise: m.rollCarriedPaise,
      actuals: m.actuals,
      categoryMap: m.categoryMap,
      moneyType: m.moneyType,
      moneyTypeAlso: m.moneyTypeAlso,
      reportCard: m.reportCard,
      daysLogged: m.daysLogged,
      noSpendDays: m.noSpendDays,
      identityBefore: m.identityBefore ? IDENTITIES[m.identityBefore].name : null,
      identityAfter: m.identityAfter ? IDENTITIES[m.identityAfter].name : null,
      theme: m.theme,
      updatedWithLateEntries: m.updatedWithLateEntries,
    })),
    insightsShown: insights.map((i) => ({
      surface: i.surface,
      shownOn: i.shownOn,
      insight: i.insight,
    })),
    notificationPreferences: p
      ? {
          daily: p.daily,
          dailyTime: p.dailyTime,
          bills: p.bills,
          salaryDay: p.salaryDay,
          checkin: p.checkin,
          goalsLevels: p.goalsLevels,
          coinsInvites: p.coinsInvites,
        }
      : null,
    notifications: notifications.map((n) => ({
      kind: n.kind,
      channel: n.channel,
      status: n.status,
      notSentBecause: n.skipReason,
      scheduledFor: iso(n.scheduledFor),
      sentAt: iso(n.sentAt),
    })),
  };
}

/** The WS6 tables the file reads, for the guard tests. */
export const DOMAIN_EXPORTED_TABLES = [
  s.financialProfiles,
  s.assessments,
  s.monthlyPlans,
  s.trackerProfiles,
  s.balanceUpdates,
  s.entries,
  s.noSpendDays,
  s.categoryRemaps,
  s.goals,
  s.goalDeposits,
  s.goalMilestones,
  s.bills,
  s.billOccurrences,
  s.statements,
  s.coinLedger,
  s.streakFreezes,
  s.userThemes,
  s.streaks,
  s.streakDays,
  s.userBadges,
  s.referrals,
  s.weeklyCheckins,
  s.monthlySummaries,
  s.notificationPrefs,
  s.notifications,
  s.insightImpressions,
].map((table) => getTableName(table));
