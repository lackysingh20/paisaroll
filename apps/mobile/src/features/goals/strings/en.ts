/**
 * Goals: P-Goals, P-GoalDetail, P-GoalEdit, P-Deposit and the milestone sheet (PRD §7). Sources in
 * the comments; every key marked PROPOSED is new wording waiting for the copy review (status file,
 * PROPOSED table). Amounts arrive formatted (₹ on screen, words for screen readers).
 */
export const goalsEn = {
  title: 'Goals',
  close: 'Close',
  retry: 'Try again',
  // copy-style §9.2.
  error: 'Something went wrong on our side. Try again in a moment.',
  offlineList: 'You’re offline. Showing what we had saved.',
  offlineNoCopy: 'You’re offline. Connect to the internet to see your goals.',
  // PRD §7.7: create, take out and edit disabled with "Needs internet".
  needsInternet: 'Needs internet',
  list: {
    // PRD §7.2.
    efStart: 'Start your emergency fund',
    newGoal: 'New goal',
    limit: 'You can have 5 goals at a time. Finish or delete one to add another.', // PRD §7.2, Proposed copy
    achieved: 'Achieved', // PROPOSED group title (PRD §7.2 "Achieved")
    // copy-style §9.3.
    emptyTitle: 'Save for what matters',
    emptyBody: 'Start with an emergency fund or a goal of your own.',
  },
  progress: {
    // PRD §7.2: "₹6,000 of ₹15,000 · by Mar", "₹1,500 a month", "₹7,500 a month · about 7 months".
    savedOf: '{{saved}} of {{target}}',
    by: 'by {{date}}',
    perMonth: '{{amount}} a month',
    aboutMonths_one: 'about {{count}} month',
    aboutMonths_other: 'about {{count}} months',
    // components.md §21: "50% done" tag; the percent is shown next to the name.
    percent: '{{percent}}%',
    done: '{{percent}}% done',
    // components.md §21 accessibility: "Saving for a new phone: forty percent. Six thousand of fifteen thousand rupees, by March."
    a11y: '{{name}}: {{percent}} percent',
  },
  // A deposit the server doesn't have yet (conflict-log 103; components.md §21).
  queued: {
    waiting: 'Waiting to sync', // as Spends
    line: '+{{amount}} · Waiting to sync', // PROPOSED: on the goal, under the saved amount
    lineA11y: '{{amount}} added, waiting to sync', // PROPOSED
    rowA11y: 'Saved on this phone, waiting to sync', // as Spends
    refusedLine: '{{amount}} · Not added', // PROPOSED
    refusedLineA11y: '{{amount}} not added', // PROPOSED
    refused: 'Not added', // PROPOSED
    remove: 'Remove', // PROPOSED
    // PROPOSED: what happened + what to do (copy-style §9.2).
    reasons: {
      cycle_closed: 'That month is closed. Remove this and add it again with a new date.',
      goal_not_active: 'This goal is finished, so nothing was added.',
      other: 'We couldn’t add this. Remove it and try again.',
    },
  },
  tiles: {
    // PRD §7.4.
    new_phone: 'New phone',
    trip: 'Trip',
    emergency_fund: 'Emergency fund',
    bike: 'Bike',
    wedding: 'Wedding',
    education: 'Education',
    other: 'Something else',
  },
  edit: {
    newTitle: 'New goal',
    editTitle: 'Edit goal',
    tiles: 'What are you saving for?', // PROPOSED
    tileRequired: 'Pick what you’re saving for', // PROPOSED (copy-style §9.2 pattern)
    name: 'Goal name', // PROPOSED
    nameHelper: '2 to 30 characters', // PROPOSED
    nameRequired: 'Enter a name for your goal', // PROPOSED (copy-style §9.2 pattern)
    nameLength: 'Use 2 to 30 characters', // PROPOSED
    // PRD §7.4 fields.
    target: 'Target amount',
    targetA11y: 'Target amount, {{amount}}',
    targetRequired: 'Enter a target', // PROPOSED
    targetTooSmall: 'Enter at least ₹500', // PROPOSED (copy-style §9.2 pattern)
    targetTooLarge: 'Enter up to ₹50,00,000', // PROPOSED (copy-style §9.2 pattern)
    byWhen: 'By when',
    months_one: '{{count}} month',
    months_other: '{{count}} months',
    keepDate: 'By {{date}}', // PROPOSED: the saved date, when editing
    saveEvery: 'Save every month',
    perDay: 'That’s about {{amount}} a day',
    start: 'Start my goal',
    later: 'Later',
    save: 'Save',
    // PRD §7.4 suggested mode: "Reach ₹50,000 → The Strategist".
    reach: 'Reach {{amount}} → {{identity}}',
    reachA11y: 'Reach {{amount}} to become {{identity}}', // PROPOSED spoken form
    // journeys J2 step 4 (skip path, no identity yet): the server sets one month's salary.
    oneMonth: 'Target: one month’s salary', // PROPOSED
    eta_one: 'About {{count}} month',
    eta_other: 'About {{count}} months',
    // copy-style §9.2.
    offline: 'You’re offline. Connect to the internet to save your goal.',
    created: 'Goal started', // PROPOSED toast
    updated: 'Changes saved',
  },
  detail: {
    // PRD §7.3: "Save ₹X a month (about ₹Y a day)".
    pace: 'Save {{monthly}} a month (about {{daily}} a day)',
    addMoney: 'Add money',
    takeOut: 'Take money out',
    edit: 'Edit',
    delete: 'Delete',
    history: 'Money in and out', // PROPOSED section title (PRD §7.3 "deposits and withdrawals list")
    noHistory: 'No money added yet.', // PROPOSED
    added: 'Added', // PROPOSED row label
    takenOut: 'Taken out', // PROPOSED row label
    rowA11y: '{{label}} {{amount}}, {{date}}', // PROPOSED
    historyOffline: 'You’re offline. Connect to the internet to see money in and out.',
    // PRD §7.3 achieved state.
    achievedBadge: 'Goal Achiever', // badge name, plan §3 E
    didIt: 'You did it',
    startNew: 'Start a new goal',
    notFound: 'This goal isn’t here any more.', // PROPOSED
    deleteTitle: 'Delete this goal?', // PROPOSED
    deleteBody: 'The money you saved goes back to your spending balance.', // PROPOSED (contract deleteGoal)
    // PRD §7.3 (SH §13.4; conflict-log 34).
    deleteCoins: 'Coins from this goal that you haven’t spent will be taken back.',
    deleteCancel: 'Keep it',
    deleteConfirm: 'Delete',
    deleteOffline: 'You’re offline. Connect to the internet to delete this goal.',
    deleted: 'Goal deleted', // PROPOSED toast
  },
  // interaction-pass.md GD1 has the title and "Use this date"; the rest is PROPOSED.
  date: {
    title: 'By when?',
    earlier: 'One month earlier',
    later: 'One month later',
    hint: 'Slide to see the monthly amount for another date',
    use: 'Use this date',
    pick: 'Pick a date', // interaction-pass.md GD1
  },
  deposit: {
    // PRD §7.5.
    addTitle: 'Add money',
    takeTitle: 'Take money out',
    amount: 'Amount',
    amountA11y: 'Amount, {{amount}}',
    // interaction-pass.md GD2. PROPOSED spoken forms.
    monthly: 'This month’s {{amount}}',
    monthlyA11y: 'This month’s, {{amount}}',
    again: 'Same as last time {{amount}}',
    againA11y: 'Same as last time, {{amount}}',
    takeHelper: 'Up to {{amount}}', // PROPOSED
    required: 'Enter an amount',
    tooSmall: 'Enter at least ₹1',
    tooLarge: 'Enter up to {{amount}}', // copy-style §9.2 pattern, as M1's "Enter up to ₹10,00,000"
    save: 'Save',
    savedOffline: 'Saved. Waiting to sync', // accessibility.md “Offline save”
    offlineAdd: 'You’re offline. Connect to the internet to add money.',
    offlineTake: 'You’re offline. Connect to the internet to take money out.',
    added: 'Added {{amount}} to {{name}}', // PROPOSED toast
    takenOut: 'Moved {{amount}} back to your spending money', // PROPOSED toast, neutral (R5)
  },
  milestone: {
    // components.md §21 "50% done"; PRD §7.3 "You did it". No success haptic (conflict-log 66).
    done: '{{percent}}% done',
    didIt: 'You did it',
    coins: '+{{count}} coins', // copy-style §8
    ok: 'Close',
  },
} as const;
