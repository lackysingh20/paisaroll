import { DAY_MS, HOUR_MS, istDayStart } from '../../core/clock';
import { defOf, type Kind, type ReminderSwitch } from './catalogue';

/**
 * The dispatcher's decisions (docs/product/notifications.md §1, §4), with no database: who gets a
 * due message, when, and which one wins the day's class-N slots.
 */

/** G3: 10 pm – 8 am IST. */
export const QUIET_HOURS = { fromHour: 22, toHour: 8 } as const;
/** G4: class-N pushes per user per IST day. */
export const DAILY_CAP = 2;
/** §1.2: N14 is deferred to the next day at 7 pm. */
const EVENING_HOUR = 19;

export interface Recipient {
  status: 'active' | 'deletion_scheduled' | 'deleted';
  /** The latest `reminders` consent row says granted (G13). */
  remindersConsent: boolean;
  switches: Record<ReminderSwitch, boolean>;
  /** The active device has an Expo push token (§4.4; no token means OS permission is off, G10). */
  hasPushDevice: boolean;
  /** Class-N pushes already sent this IST day (G4). */
  classNSentToday: number;
  /** A rank-1 (salary-day) push is still scheduled later this IST day (§1.2). */
  salaryDayPushLaterToday: boolean;
}

export interface Candidate {
  id: string;
  kind: Kind;
  scheduledFor: Date;
  /** Times it already lost on the cap and was deferred (§1.2). */
  deferrals: number;
}

export type SkipReason =
  | 'account_deleted'
  | 'deletion_scheduled'
  | 'switched_off'
  | 'no_consent'
  | 'no_device'
  | 'daily_cap';

export type Decision =
  | { id: string; action: 'send' }
  | { id: string; action: 'skip'; reason: SkipReason }
  /** Quiet hours: the same message, later (G3). */
  | { id: string; action: 'wait'; until: Date }
  /** Lost on the daily cap and deferred to the next allowed slot (§1.2). */
  | { id: string; action: 'defer'; until: Date };

function istHourOf(at: Date) {
  return (at.getTime() - istDayStart(at).getTime()) / HOUR_MS;
}

export function inQuietHours(at: Date) {
  const hour = istHourOf(at);
  return hour >= QUIET_HOURS.fromHour || hour < QUIET_HOURS.toHour;
}

/** The 8 am IST that ends the quiet hours `at` is in. */
export function quietHoursEnd(at: Date) {
  const eight = istDayStart(at).getTime() + QUIET_HOURS.toHour * HOUR_MS;
  return new Date(at.getTime() < eight ? eight : eight + DAY_MS);
}

/** `hour`:00 IST on the IST day after `at`'s. */
function nextDayAt(at: Date, hour: number) {
  return new Date(istDayStart(at).getTime() + DAY_MS + hour * HOUR_MS);
}

/** Decisions for one user's due messages, in the order given. */
export function decide(now: Date, r: Recipient, candidates: readonly Candidate[]): Decision[] {
  const out = new Map<string, Decision>();
  const contenders: Candidate[] = [];
  for (const c of candidates) {
    const def = defOf(c.kind);
    const skip = (reason: SkipReason) => out.set(c.id, { id: c.id, action: 'skip', reason });
    if (r.status === 'deleted') skip('account_deleted');
    // retention.md §7.2 step 5: every job stops for the user, except N05 itself.
    else if (r.status === 'deletion_scheduled' && c.kind !== 'N05') skip('deletion_scheduled');
    else if (def.switch && !r.switches[def.switch]) skip('switched_off');
    else if (def.class === 'N' && !r.remindersConsent) skip('no_consent');
    // A push to another device (N03) finds its own target when it is sent.
    else if (def.channel === 'push' && !def.to && !r.hasPushDevice) skip('no_device');
    else if (inQuietHours(now))
      out.set(c.id, { id: c.id, action: 'wait', until: quietHoursEnd(now) });
    else if (def.class === 'T') out.set(c.id, { id: c.id, action: 'send' });
    else contenders.push(c);
  }

  const rankOf = (c: Candidate) => defOf(c.kind).rank ?? Number.MAX_SAFE_INTEGER;
  const salaryDayNow = contenders.some((c) => rankOf(c) === 1);
  let slots = DAILY_CAP - r.classNSentToday - (r.salaryDayPushLaterToday && !salaryDayNow ? 1 : 0);
  const ranked = [...contenders].sort(
    (a, b) =>
      rankOf(a) - rankOf(b) ||
      a.scheduledFor.getTime() - b.scheduledFor.getTime() ||
      a.id.localeCompare(b.id),
  );
  for (const c of ranked) {
    if (slots > 0) {
      slots -= 1;
      out.set(c.id, { id: c.id, action: 'send' });
      continue;
    }
    const lose = defOf(c.kind).onLose;
    if (lose.kind === 'defer' && c.deferrals < lose.times) {
      const hour = lose.to === 'evening' ? EVENING_HOUR : QUIET_HOURS.toHour;
      out.set(c.id, { id: c.id, action: 'defer', until: nextDayAt(now, hour) });
    } else {
      out.set(c.id, { id: c.id, action: 'skip', reason: 'daily_cap' });
    }
  }
  return candidates.map((c) => out.get(c.id)!);
}

const DEFERRED = /#d(\d+)$/;

/** How many times a message was deferred, from its dedupe key. */
export function deferralsOf(dedupeKey: string) {
  const match = DEFERRED.exec(dedupeKey);
  return match ? Number(match[1]) : 0;
}

/**
 * The dedupe key of a deferred copy: the original key plus `#d<n>`. The original row stays (as
 * skipped), so a producer retrying with the original key still hits the unique index.
 */
export function deferredKey(dedupeKey: string, n: number) {
  return `${dedupeKey.replace(DEFERRED, '')}#d${n}`;
}

/**
 * G6: never the same variant twice in a row, the least recently used first. With a fixed list,
 * that is plain rotation over the user's earlier sends of the kind.
 */
export function variantFor(sentBefore: number, variants: number) {
  return sentBefore % variants;
}

/**
 * G4 (owner, conflict-log 107): the variant after the one last sent, so a variant passed over
 * (N12 v3 without a streak) can't make the next send repeat. `last` is the recorded variant
 * (`v2`, or `read_v1` for an alternate copy); null when it isn't this copy's, or none was recorded.
 */
export function variantAfter(last: string | null, copyKey: string | undefined, variants: number) {
  const m = last?.match(/^(?:([a-z_]+)_)?v(\d+)$/);
  if (!m || (m[1] ?? undefined) !== copyKey) return null;
  return Number(m[2]) % variants;
}

/** G1, and G2 (PROPOSED): push and SMS text never carries a rupee amount. Coin counts are fine. */
export function hasRupeeAmount(text: string) {
  // CL 80: any digits after ₹, however much white space sits between them.
  return /₹\s*\d|\b(?:rs\.?|inr)\s*\d|\d\s*rupees?\b/i.test(text);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** copy-style §8: "5 Dec", with the year only when it isn't this year ("5 Dec 2027"). */
export function shortDate(isoDate: string, today: string) {
  const [year, month, day] = isoDate.split('-');
  const text = `${Number(day)} ${MONTHS[Number(month) - 1]}`;
  return year === today.slice(0, 4) ? text : `${text} ${year}`;
}
