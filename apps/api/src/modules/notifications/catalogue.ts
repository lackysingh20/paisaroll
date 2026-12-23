/**
 * The notifications the dispatcher handles, from docs/product/notifications.md: class (§1.1),
 * channel, the P-Reminders switch (§1.3), and for class N the priority rank and what happens when
 * it loses on the daily cap (§1.2). N01, N02 and N06 are sent by WS2 directly; N11 is left out
 * because §1.2 gives it no rank (open question).
 */

/** The `notification_prefs` switches (§1.3). */
export type ReminderSwitch =
  'bills' | 'salaryDay' | 'daily' | 'checkin' | 'goalsLevels' | 'coinsInvites';

/**
 * §1.2 "If it loses": dropped, or deferred to the next allowed slot at most `times` times, one IST
 * day each. `morning` is the first slot after quiet hours (8 am); `evening` is 7 pm (N14).
 */
export type OnLose = { kind: 'drop' } | { kind: 'defer'; times: number; to: 'morning' | 'evening' };

export interface KindDef {
  class: 'T' | 'N';
  channel: 'push' | 'sms';
  /** Null: always on (§1.3). */
  switch: ReminderSwitch | null;
  /** Class N only (§1.2), 1 highest. */
  rank: number | null;
  onLose: OnLose;
  /**
   * Who the push goes to: the active device (§4.4), or for N03 the device whose session the
   * sign-in revoked, named by the session id in the dedupe key (auth-sessions §5).
   */
  to?: 'revoked_device';
}

const drop: OnLose = { kind: 'drop' };

export const CATALOGUE = {
  // G3: quiet hours are respected; the N03 exemption is Proposed and not signed off.
  N03: {
    class: 'T',
    channel: 'push',
    switch: null,
    rank: null,
    onLose: drop,
    to: 'revoked_device',
  },
  N04: { class: 'T', channel: 'push', switch: null, rank: null, onLose: drop },
  N05: { class: 'T', channel: 'sms', switch: null, rank: null, onLose: drop },
  N07: { class: 'T', channel: 'push', switch: 'bills', rank: null, onLose: drop },
  N08: { class: 'T', channel: 'push', switch: 'bills', rank: null, onLose: drop },
  // Rank 1 never loses: on salary day it is merged with N11 (§3), and the dispatcher keeps a slot
  // for it. If the day's 2 are somehow used already, G4 (master plan §4) wins and it is dropped.
  N09: { class: 'N', channel: 'push', switch: 'salaryDay', rank: 1, onLose: drop },
  N10: { class: 'N', channel: 'push', switch: 'salaryDay', rank: 1, onLose: drop },
  N12: { class: 'N', channel: 'push', switch: 'daily', rank: 3, onLose: drop },
  N13: { class: 'N', channel: 'push', switch: 'daily', rank: 4, onLose: drop },
  N14: {
    class: 'N',
    channel: 'push',
    switch: 'checkin',
    rank: 2,
    onLose: { kind: 'defer', times: 1, to: 'evening' },
  },
  N15: { class: 'N', channel: 'push', switch: 'goalsLevels', rank: 9, onLose: drop },
  N16: {
    class: 'N',
    channel: 'push',
    switch: 'goalsLevels',
    rank: 5,
    // Conflict-log 107 G7: deferred to the next 7 pm, N16's own slot (§2.4), up to 2 days.
    onLose: { kind: 'defer', times: 2, to: 'evening' },
  },
  // §1.2 also says "still ≥ 25 days before expiry": that check belongs to N17's producer.
  N17: {
    class: 'N',
    channel: 'push',
    switch: 'coinsInvites',
    rank: 8,
    onLose: { kind: 'defer', times: 3, to: 'morning' },
  },
  N18: { class: 'N', channel: 'push', switch: 'coinsInvites', rank: 7, onLose: drop },
  N19: {
    class: 'N',
    channel: 'push',
    switch: 'coinsInvites',
    rank: 6,
    onLose: { kind: 'defer', times: 2, to: 'morning' },
  },
  N20: { class: 'N', channel: 'push', switch: 'goalsLevels', rank: 9, onLose: drop },
} as const satisfies Record<string, KindDef>;

export type Kind = keyof typeof CATALOGUE;

export function isKind(kind: string): kind is Kind {
  return Object.hasOwn(CATALOGUE, kind);
}

export function defOf(kind: Kind): KindDef {
  return CATALOGUE[kind];
}

export interface PushCopy {
  title?: string;
  /**
   * In rotation order: v1, v2, … (G6). A variant whose placeholders can't all be filled is passed
   * over for the next one (N12 v3 needs a streak of 2 or more).
   */
  variants: readonly string[];
  deepLink: string;
  /**
   * Copy used instead when the send-time params name it in `copy`: the salary-day push merged with
   * the monthly read and the level-up (§3).
   */
  alternates?: Record<string, Omit<PushCopy, 'alternates'>>;
}

/**
 * Seed copy for pushes (§2), word for word. A kind's producer adds its copy here when it is built;
 * live copy edited in A-Content isn't read yet (open question). `{name}` placeholders are filled
 * when the push is sent (`params.ts`), in the text and the deep link.
 */
export const PUSH_COPY: Partial<Record<Kind, PushCopy>> = {
  N03: {
    title: 'Logged in on another phone',
    variants: [
      'Your PaisaRoll account was just opened on a new phone. Not you? Contact support from the app.',
    ],
    deepLink: 'paisaroll://you/help',
  },
  N04: {
    title: 'Your data is ready',
    variants: ['Your PaisaRoll data export is ready to download for 7 days.'],
    deepLink: 'paisaroll://you/privacy/export',
  },
  N07: {
    variants: [
      "{bill} is due on {date}. Mark it paid once it's done.",
      'Heads-up: {bill} is due on {date}.',
      '{bill} is due in 2 days. Keep the money ready.',
    ],
    deepLink: 'paisaroll://bills',
  },
  N08: {
    variants: ['{bill} is due today.', "Today's the day for {bill}. Tap to mark it paid."],
    deepLink: 'paisaroll://bills',
  },
  N09: {
    variants: [
      "Salary aayi! Your new month is set up. See today's ₹ a day.",
      'New month, fresh plan. Your ₹ a day is ready.',
    ],
    deepLink: 'paisaroll://home',
    alternates: {
      read: {
        variants: ['Salary aayi! Your {month} read is ready and your new month is set up.'],
        deepLink: 'paisaroll://monthly-read/{cycle}',
      },
      level_up: {
        variants: ['Salary day, and good news about your money level. Your {month} read is ready.'],
        deepLink: 'paisaroll://monthly-read/{cycle}',
      },
    },
  },
  N10: {
    variants: [
      'Update your balance to start the new month.',
      "Salary day! Add today's balance and your plan is ready.",
    ],
    deepLink: 'paisaroll://balance',
    alternates: {
      read: {
        variants: ['Salary day! Update your balance, then read how {month} went.'],
        deepLink: 'paisaroll://monthly-read/{cycle}',
      },
    },
  },
  N12: {
    variants: [
      "Log today's spends to keep your streak going.",
      'Aaj ka hisaab? It takes 10 seconds.',
      'Keep your {n}-day streak going. One spend is enough.',
      'Spent nothing today? Tap to mark a no-spend day.',
    ],
    deepLink: 'paisaroll://add',
  },
  N13: {
    variants: [
      'We used a streak freeze for yesterday. Your {n}-day streak is safe.',
      'Missed yesterday? Your freeze kept your {n}-day streak going.',
    ],
    deepLink: 'paisaroll://rewards/streak',
  },
  N14: {
    variants: [
      'Your weekly check-in is ready. 2 minutes, one small win.',
      'How did your week go? Your check-in is ready.',
    ],
    deepLink: 'paisaroll://check-in/{id}',
  },
  N15: {
    variants: ["You're {pct}% of the way to {goal}!", '{goal} is {pct}% done. Shabaash!'],
    deepLink: 'paisaroll://goals/{id}',
    alternates: {
      achieved: {
        variants: ['You did it: {goal} is fully saved.'],
        deepLink: 'paisaroll://goals/{id}',
      },
    },
  },
  N16: {
    variants: [
      'Your money type is ready. Want to see it?',
      "We've spotted your spending style. Tap to meet your money type.",
    ],
    deepLink: 'paisaroll://insights/money-type/reveal',
  },
  N20: {
    variants: ['Good news about your money level. Tap to see.'],
    deepLink: 'paisaroll://level-up',
  },
  N17: {
    variants: [
      '{n} coins expire on {date}. You can use them on streak freezes or themes.',
      'Reminder: {n} of your coins expire on {date}.',
    ],
    deepLink: 'paisaroll://rewards',
  },
  N18: {
    variants: [
      'A friend joined PaisaRoll with your invite.',
      'Your invite worked: a friend just joined.',
    ],
    deepLink: 'paisaroll://invite',
  },
  N19: {
    variants: [
      '+100 coins: a friend you invited finished setting up.',
      'Your friend is all set up. +100 coins for you.',
    ],
    deepLink: 'paisaroll://rewards',
  },
};
