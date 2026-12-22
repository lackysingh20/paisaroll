/**
 * P-CheckIn (PRD §9.6). Its cards are Proposed content there, so every line is PROPOSED wording
 * unless a source is named. Amounts arrive formatted (₹ on screen, words for screen readers).
 */
export const checkinEn = {
  title: 'Weekly check-in', // copy-style §4
  close: 'Close',
  retry: 'Try again',
  done: 'Done',
  week: 'Week to {{day}}',
  // copy-style §9.2.
  error: 'Something went wrong on our side. Try again in a moment.',
  offlineCached: 'You’re offline. Showing what we had saved.',
  offline: 'You’re offline. Connect to the internet to see your check-in.',
  offlineDone: 'You’re offline. Connect to the internet to finish your check-in.',
  none: 'No check-in right now. Keep logging and your next one will show up here.',
  finished: 'You’ve finished this week’s check-in.',
  ended: 'That week’s check-in has closed.',
  yourWeek: {
    title: 'Your week',
    logged_one: 'You logged on {{count}} day',
    logged_other: 'You logged on {{count}} days',
    streak: '{{count}}-day streak',
  },
  spending: {
    title: 'Your spends',
    spent: 'Spent this week', // PRD §9.6 card 2
    lifestyle: 'Lifestyle left this cycle', // PRD §9.6 card 2
    // interaction-pass CI1, PROPOSED words for the bar's printed line.
    bar: 'Lifestyle this cycle: planned {{planned}} · spent {{spent}}',
    barAllUsed: 'Lifestyle this cycle: planned {{planned}} · all used',
    barA11y: 'Lifestyle this cycle: planned {{planned}}, spent {{spent}}',
    barAllUsedA11y: 'Lifestyle this cycle: planned {{planned}}, all used',
  },
  win: {
    title: 'One win', // PRD §9.6 card 3
    goal_deposit: 'You saved {{amount}} this week',
    goal_deposit_plain: 'You added money to a goal this week',
    no_spend_days_one: '{{count}} no-spend day',
    no_spend_days_other: '{{count}} no-spend days',
    bucket_within_plan: 'You kept spending within plan',
  },
  tryNext: 'One thing to try next week', // PRD §9.6 card 4
  comingUp: {
    title: 'Coming up', // PRD §9.6 card 5
    due: 'due {{day}}',
    noBills: 'No bills due before your salary.',
    toSalary_one: '{{count}} day to salary',
    toSalary_other: '{{count}} days to salary',
  },
  toast: {
    coins: '+{{count}} coins for your weekly check-in', // after I01 "+20 coins for a 7-day streak"
    done: 'Check-in done',
  },
} as const;
