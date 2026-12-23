/**
 * Rewards: P-Rewards, P-CoinHistory, P-Themes, P-FreezeSheet, P-StreakSheet and P-BadgeSheet
 * (PRD §9; screens.md §8). Sources in the comments; every key marked PROPOSED is new wording
 * waiting for the copy review. Coins are never money (copy-style §1 rule 4, §8 "Coins"); no
 * countdowns, "last chance" or other pressure (PRD §9.5 rule 7).
 */
export const rewardsEn = {
  // screens.md §8 names; copy-style §9.2.
  title: 'Rewards',
  close: 'Close',
  retry: 'Try again',
  error: 'Something went wrong on our side. Try again in a moment.',
  offlineList: 'You’re offline. Showing what we had saved.',
  offlineNoCopy: 'You’re offline. Connect to the internet to see your rewards.',
  needsInternet: 'Needs internet',
  // copy-style §7 DIS-8.
  disclaimer:
    'Coins have no cash value. They can’t be bought, sold, transferred or swapped for money, and they expire 12 months after you earn them.',
  // copy-style §8 "Coins".
  coins_one: '{{count}} coin',
  coins_other: '{{count}} coins',
  plusCoins_one: '+{{count}} coin',
  plusCoins_other: '+{{count}} coins',
  minusCoins_one: '−{{count}} coin',
  minusCoins_other: '−{{count}} coins',
  balance: {
    noCashValue: 'No cash value', // direction-ac.md §3.6
    // PRD §9.2 "60 coins expire on 31 Dec".
    expiry_one: '{{count}} coin expires on {{date}}',
    expiry_other: '{{count}} coins expire on {{date}}',
    // PRD §9.2 "+N pending" (offline-sync §10): held referral coins and the phone's prediction.
    pending: '+{{count}} pending',
    pendingA11y_one: '{{count}} coin pending. It isn’t in your balance yet.', // PROPOSED
    pendingA11y_other: '{{count}} coins pending. They aren’t in your balance yet.', // PROPOSED
  },
  streak: {
    title: 'Your streak', // PROPOSED
    // Home's StreakChip wording (home strings; PRD §6.2).
    days_one: '{{count}}-day streak',
    days_other: '{{count}}-day streak',
    start: 'Start a streak',
    // components.md §24 accessibility "2 streak freezes ready".
    freezes_one: '{{count}} streak freeze ready',
    freezes_other: '{{count}} streak freezes ready',
    noFreezes: 'No streak freezes yet', // PROPOSED
    getFreeze: 'Get a freeze', // PRD §9.2
    howItWorks: 'How streaks work', // screens.md P-StreakSheet
  },
  // interaction-pass.md RW1. An empty day says only "Nothing logged" (components.md §22).
  strip: {
    logged: 'Logged',
    frozen: 'Freeze used',
    none: 'Nothing logged',
    today: 'Today',
    dayA11y: '{{day}}: {{state}}', // as Insights' day map
    todayA11y: 'Today, {{day}}', // as Insights' day map
  },
  earn: {
    title: 'Earn coins', // PRD §9.2
    allWays: 'All ways to earn', // PRD §9.2
    fewer: 'Show fewer', // PROPOSED
    // PRD §9.2 progress chips: "In progress", "2 days left", "Earned 20".
    inProgress: 'In progress',
    daysLeft_one: '{{count}} day left',
    daysLeft_other: '{{count}} days left',
    earned: 'Earned {{count}}',
    // PRD §9.9 earn table, as task names. PROPOSED: the table's words adapted to task wording.
    reasons: {
      tracker_setup: 'Finish tracker setup',
      first_goal: 'Create your first goal',
      goal_milestone: 'A goal reaches 25%, 50% or 75%',
      goal_achieved: 'Reach a goal',
      streak_week: 'Log 7 days in a row',
      no_spend_day: 'Mark a no-spend day',
      lifestyle_within_plan: 'Keep Lifestyle within plan this cycle',
      balance_fresh: 'Keep your balance up to date this cycle',
      weekly_checkin: 'Finish your weekly check-in',
      referral: 'A friend sets up PaisaRoll with your code',
      support_adjustment: 'Added by support', // PROPOSED
    },
  },
  use: {
    title: 'Use coins', // PRD §9.2
    freeze: 'Streak freeze', // PRD §9.2
    themes: 'Themes for your month', // E6 (conflict-log 107); P-Themes title
    themesBody: 'Colours for your monthly read', // PROPOSED
    use: 'Use', // PRD §9.2
    useNamed: 'Use {{name}}', // PROPOSED spoken form
    buyNamed: 'Buy {{name}}', // PROPOSED spoken form
    cost_one: '{{count}} coin',
    cost_other: '{{count}} coins',
    // PRD §9.2 "how many more coins are needed, without urgency". PROPOSED wording.
    needMore_one: '{{count}} more coin needed',
    needMore_other: '{{count}} more coins needed',
    maxHeld: 'You already have {{count}} freezes', // PRD §9.5 rule 7
  },
  badges: {
    title: 'Badges', // PRD §9.2
    new: 'New badge: {{badge}}', // notifications.md I02
    // PRD §9.7 names.
    names: {
      goal_achiever: 'Goal Achiever',
      streak_7: '7-Day Streak',
      no_spend_hero: 'No-Spend Hero',
      saver_10k: '₹10K Saver',
      a_grade: 'A Grade',
      squad_builder: 'Squad Builder',
    },
    // PRD §9.7 "Earned when", as how to earn it (components.md §26 example for No-Spend Hero).
    how: {
      goal_achiever: 'Reach 100% on your first goal.', // PROPOSED
      streak_7: 'Log 7 days in a row.', // PROPOSED
      no_spend_hero: 'Mark 8 no-spend days in a cycle to earn it.', // components.md §26
      saver_10k: 'Save ₹10,000 in total in your goals and emergency fund.', // PROPOSED
      a_grade: 'Get an A on your report card.', // PROPOSED
      squad_builder: 'Get 3 friends set up with your invite code.', // PROPOSED
    },
    // components.md §26 "Earned 12 Nov" / "Locked".
    earned: 'Earned {{date}}',
    locked: 'Locked',
    a11yEarned: '{{name}} badge, earned {{date}}',
    a11yLocked: '{{name}} badge, locked. {{how}}',
  },
  invite: 'Invite friends', // PRD §9.2
  history: {
    open: 'Coin history', // screens.md P-CoinHistory
    title: 'Coin history',
    emptyTitle: 'No coins yet', // PROPOSED
    emptyBody: 'Coins you earn and use will show here.', // PROPOSED
    more: 'Show more', // PROPOSED
    // PRD §9.3: earned, spent, expired, reversed, each with the reason in words.
    types: {
      earn: 'Earned', // PROPOSED
      spend: 'Used', // PROPOSED ("use coins", copy-style §6)
      expire: 'Expired', // PROPOSED
      reverse: 'Taken back', // PROPOSED
    },
    spendReasons: {
      streak_freeze: 'Streak freeze',
      wrap_theme: 'Wrap theme',
      expiry: 'Coins expired', // PROPOSED
      reversal: 'Coins taken back', // PROPOSED
    },
    // contract CoinEntry.detail, in words. PROPOSED.
    details: {
      goal_deleted: 'Goal deleted',
      goal_target_lowered: 'Goal target lowered',
      referral_rejected: 'Invite not eligible',
      support: 'Changed by support',
      no_spend_cleared: 'A spend was added on a no-spend day',
    },
    line: '{{type}} · {{date}}',
    rowA11y: '{{type}}, {{reason}}, {{coins}}, {{date}}',
    // PRD §9.3 "Pending items are labelled until the server confirms": held referral coins
    // (GET /coins/pending). The friend is never named. PROPOSED.
    pending: 'Pending',
    expected: 'expected {{date}}',
  },
  themes: {
    title: 'Themes for your month', // screens.md P-Themes
    body: 'Bought once, yours to keep.', // PROPOSED (PRD §9.4 "Bought once, kept forever")
    // contract ThemeKey; final names are open question Q4. PROPOSED.
    names: { classic: 'Classic', sunset: 'Sunset', royal_night: 'Royal night' },
    free: 'Free', // PRD §9.4 "Classic (free, default)"
    inUse: 'In use', // PROPOSED
    owned: 'Yours', // PROPOSED
    use: 'Use', // PRD §9.4
    buy: 'Buy', // PRD §9.4
    confirmTitle_one: 'Use {{count}} coin for {{theme}}?',
    confirmTitle_other: 'Use {{count}} coins for {{theme}}?', // PRD §9.4
    confirmBody: 'You keep the theme for good, and you can switch back any time.', // PROPOSED
    confirm_one: 'Use {{count}} coin',
    confirm_other: 'Use {{count}} coins', // PROPOSED (screens.md "Use 50 coins")
    cancel: 'Not now', // screens.md P-FreezeSheet exit; copy-style §6 neutral choice
    bought: '{{theme}} is yours', // PROPOSED
    selected: 'Using {{theme}}', // PROPOSED
    owned409: 'You already have this theme.', // API message for theme_owned
    rowA11y: '{{name}}, {{state}}',
  },
  freeze: {
    // PRD §9.5 rule 7.
    title_one: 'Use {{count}} coin for a streak freeze?',
    title_other: 'Use {{count}} coins for a streak freeze?',
    body: 'It covers one missed day.',
    confirm_one: 'Use {{count}} coin',
    confirm_other: 'Use {{count}} coins', // screens.md P-FreezeSheet
    cancel: 'Not now', // screens.md P-FreezeSheet
    maxHeld: 'You already have {{count}} freezes',
    need: 'You need {{cost}} coins. You have {{balance}}.',
    bought_one: 'You have {{count}} streak freeze ready.', // PROPOSED
    bought_other: 'You have {{count}} streak freezes ready.', // PROPOSED
  },
  streakSheet: {
    title: 'How streaks work', // screens.md P-StreakSheet
    // PRD §9.5 rules 1, 3, 4 and 6 in words. PROPOSED wording.
    daily: 'Log at least one spend, or tap “No spend today”, every day to keep your streak going.',
    freeze_one: 'A streak freeze costs {{count}} coin and covers one missed day.',
    freeze_other: 'A streak freeze costs {{count}} coins and covers one missed day.',
    hold: 'You can hold {{count}} at a time. If you miss a day, one is used for you.',
    frozen: 'A frozen day keeps your streak going but doesn’t add a day to it.',
    fresh: 'With no freeze, a missed day starts a new streak. New day, fresh start.',
  },
} as const;
