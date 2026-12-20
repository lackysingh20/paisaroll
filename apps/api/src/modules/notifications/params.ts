import { schema } from '@paisaroll/db';
import { addDays, daysBetween, IDENTITY_KEYS, type LocalDate } from '@paisaroll/engine';
import { and, desc, eq, gt, ne } from 'drizzle-orm';
import type { Tx } from '../../core/db';
import { unpaidBillName } from '../bills';
import { coinsExpiringOn, ledgerRows } from '../coins';
import { loggedOn } from '../streaks';
import type { Kind } from './catalogue';
import { balanceNow, getTrackerRow } from '../tracker';
import { shortDate } from './rules';
import type { NotificationRow } from './store';

const {
  assessments,
  goals,
  monthlySummaries,
  privacyRequests,
  streakDays,
  streaks,
  weeklyCheckins,
} = schema;

/** §1.2: N17 is still sent after a deferral only while the coins are 25 or more days from expiry. */
export const N17_MIN_DAYS_LEFT = 25;

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** The key's parts after the kind, without a deferral's `#d<n>`. */
function keyParts(dedupeKey: string): string[] {
  return dedupeKey.split('#')[0]!.split(':').slice(1);
}

/** A cycle's name in the salary-day push: the month its middle day falls in (Proposed). */
export function cycleMonth(start: LocalDate, end: LocalDate): string {
  const mid = addDays(start, Math.floor(daysBetween(start, end) / 2));
  return MONTH_NAMES[Number(mid.slice(5, 7)) - 1]!;
}

/** The closed streak, counted through the day before `day` (null when not closed up to then). */
async function streakBefore(tx: Tx, userId: string, day: LocalDate): Promise<number | null> {
  const [row] = await tx.select().from(streaks).where(eq(streaks.userId, userId)).limit(1);
  if (!row?.lastClosedDay || row.lastClosedDay < addDays(day, -1)) return null;
  return row.current;
}

/**
 * The values a push's placeholders need, read when it is sent from what its dedupe key names (for
 * example `N07:<bill id>:<due date>`), so nothing extra is stored. Null: the message is no longer
 * due and is skipped (G5), for example a bill marked paid or a day logged before the reminder.
 * `copy` picks one of the kind's alternate copies (§3); `kind`, when it differs from the row's,
 * is the kind actually sent (the salary-day push, N09 or N10).
 */
export async function paramsFor(
  tx: Tx,
  row: NotificationRow & { kind: Kind },
  now: Date,
  today: LocalDate,
): Promise<Record<string, string> | null> {
  const parts = keyParts(row.dedupeKey);
  switch (row.kind) {
    case 'N04': {
      // Only while the user's file is still there to download.
      const exportId = parts[0];
      if (!exportId) return null;
      const [ready] = await tx
        .select({ id: privacyRequests.id })
        .from(privacyRequests)
        .where(
          and(
            eq(privacyRequests.id, exportId),
            eq(privacyRequests.userId, row.userId),
            eq(privacyRequests.kind, 'export'),
            eq(privacyRequests.status, 'ready'),
            gt(privacyRequests.downloadExpiresAt, now),
          ),
        )
        .limit(1);
      return ready ? {} : null;
    }
    case 'N07':
    case 'N08': {
      const [billId, due] = parts;
      if (!billId || !due) return null;
      const name = await unpaidBillName(tx, row.userId, billId, due as LocalDate);
      return name === null ? null : { bill: name, date: shortDate(due, today), id: billId };
    }
    case 'N09':
    case 'N10': {
      const day = parts[0] as LocalDate | undefined;
      if (!day) return null;
      // N09 or N10 as the balance stands now, not as it stood at 00:10: a salary re-credited by a
      // late entry, or a balance updated, before 9 am gets N09.
      const tracker = await getTrackerRow(tx, row.userId);
      const kind = tracker
        ? (await balanceNow(tx, { clock: { now: () => now } }, tracker, today)).outdated
          ? 'N10'
          : 'N09'
        : row.kind;
      const [read] = await tx
        .select()
        .from(monthlySummaries)
        .where(
          and(
            eq(monthlySummaries.userId, row.userId),
            eq(monthlySummaries.cycleEnd, addDays(day, -1)),
          ),
        )
        .limit(1);
      if (!read) return { kind };
      const from = read.identityBefore;
      const to = read.identityAfter;
      const rose = from && to && IDENTITY_KEYS.indexOf(to) > IDENTITY_KEYS.indexOf(from);
      return {
        kind,
        copy: kind === 'N09' && rose ? 'level_up' : 'read',
        month: cycleMonth(read.cycleStart as LocalDate, read.cycleEnd as LocalDate),
        cycle: read.cycleStart,
      };
    }
    case 'N12': {
      // Only on the day it was planned for, and not once the day is logged (§5 criterion 1).
      const day = parts[0] as LocalDate | undefined;
      if (day !== today || (await loggedOn(tx, row.userId, day))) return null;
      const n = await streakBefore(tx, row.userId, day);
      // v3 only with a streak of 2 or more; without `n` it is passed over.
      return n !== null && n >= 2 ? { n: String(n) } : {};
    }
    case 'N13': {
      const day = parts[0] as LocalDate | undefined;
      if (!day) return null;
      const [d] = await tx
        .select({ outcome: streakDays.outcome })
        .from(streakDays)
        .where(and(eq(streakDays.userId, row.userId), eq(streakDays.day, day)))
        .limit(1);
      // A late entry may have logged the day since, and the freeze came back.
      if (d?.outcome !== 'frozen') return null;
      const n = await streakBefore(tx, row.userId, addDays(day, 1));
      return n !== null && n > 0 ? { n: String(n) } : null;
    }
    case 'N14': {
      const weekEnding = parts[0];
      if (!weekEnding) return null;
      const [c] = await tx
        .select()
        .from(weeklyCheckins)
        .where(
          and(eq(weeklyCheckins.userId, row.userId), eq(weeklyCheckins.weekEnding, weekEnding)),
        )
        .limit(1);
      if (!c || c.completedAt !== null || c.availableUntil <= now) return null;
      return { id: c.id };
    }
    case 'N15': {
      // Only while the goal is still there (PROPOSED).
      const [goalId, pct] = parts;
      if (!goalId || !pct) return null;
      const [goal] = await tx
        .select({ name: goals.name })
        .from(goals)
        .where(and(eq(goals.id, goalId), eq(goals.userId, row.userId), ne(goals.status, 'deleted')))
        .limit(1);
      if (!goal) return null;
      return {
        goal: goal.name,
        pct,
        id: goalId,
        ...(pct === '100' ? { copy: 'achieved' } : {}),
      };
    }
    case 'N20': {
      // Only while the assessment that rose is still the latest (PROPOSED).
      const [latest] = await tx
        .select({ id: assessments.id })
        .from(assessments)
        .where(eq(assessments.userId, row.userId))
        .orderBy(desc(assessments.createdAt))
        .limit(1);
      return latest && latest.id === parts[0] ? {} : null;
    }
    case 'N17': {
      const on = parts[0] as LocalDate | undefined;
      if (!on || daysBetween(today, on) < N17_MIN_DAYS_LEFT) return null;
      const n = coinsExpiringOn(await ledgerRows(tx, row.userId), on);
      return n > 0 ? { n: String(n), date: shortDate(on, today) } : null;
    }
    default:
      return {};
  }
}

/** Fills `{name}` placeholders; null when one has no value. */
export function fill(text: string, params: Record<string, string>): string | null {
  let missing = false;
  const out = text.replace(/\{(\w+)\}/g, (_, k: string) => {
    const v = params[k];
    if (v === undefined) missing = true;
    return v ?? '';
  });
  return missing ? null : out;
}
