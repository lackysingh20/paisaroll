/**
 * Spends, add sheet, entry, entry list, cycles and balance (PRD §6.6–§6.12). Copy follows
 * copy-style.md; sources in the comments. Amounts are never inside a string: they render with
 * AmountText next to these words.
 */
export const spendsEn = {
  title: 'Spends',
  date: {
    today: 'Today',
    yesterday: 'Yesterday',
    // copy-style §8: "Sat 28 Nov", "5 Dec", "1–30 Nov", "28 Nov – 27 Dec".
    weekdayDayMonth: '{{weekday}} {{day}} {{month}}',
    dayMonth: '{{day}} {{month}}',
    dayMonthYear: '{{day}} {{month}} {{year}}',
    rangeSameMonth: '{{startDay}}–{{endDay}} {{month}}',
    rangeTwoMonths: '{{start}} – {{end}}',
    // For screen readers (accessibility.md §4).
    rangeSameMonthFull: '{{startDay}} to {{endDay}} {{month}}',
    rangeTwoMonthsFull: '{{start}} to {{end}}',
    time: '{{hour}}:{{minute}} {{period}}',
    timeOnHour: '{{hour}} {{period}}',
    am: 'am',
    pm: 'pm',
    months: {
      m1: 'Jan',
      m2: 'Feb',
      m3: 'Mar',
      m4: 'Apr',
      m5: 'May',
      m6: 'Jun',
      m7: 'Jul',
      m8: 'Aug',
      m9: 'Sep',
      m10: 'Oct',
      m11: 'Nov',
      m12: 'Dec',
    },
    weekdays: { d0: 'Sun', d1: 'Mon', d2: 'Tue', d3: 'Wed', d4: 'Thu', d5: 'Fri', d6: 'Sat' },
    monthsFull: {
      m1: 'January',
      m2: 'February',
      m3: 'March',
      m4: 'April',
      m5: 'May',
      m6: 'June',
      m7: 'July',
      m8: 'August',
      m9: 'September',
      m10: 'October',
      m11: 'November',
      m12: 'December',
    },
    weekdaysFull: {
      d0: 'Sunday',
      d1: 'Monday',
      d2: 'Tuesday',
      d3: 'Wednesday',
      d4: 'Thursday',
      d5: 'Friday',
      d6: 'Saturday',
    },
    ago: {
      justNow: 'just now',
      minutes: '{{count}} min ago',
      hours_one: '{{count}} hour ago',
      hours_other: '{{count}} hours ago',
      days_one: '{{count}} day ago',
      days_other: '{{count}} days ago',
    },
  },
  cycleChip: { a11y: 'Salary cycle {{range}}. Change cycle' },
  card: {
    left: 'Left until salary',
    perDay: 'a day',
    daysToSalary_one: '{{count}} day to salary',
    daysToSalary_other: '{{count}} days to salary',
    updated: 'Updated {{ago}}',
    edit: 'Edit',
    editA11y: 'Edit bank balance',
    income: 'Income',
    salary: 'Salary', // PRD §6.2 day-1 variant
    nextSalary: 'Next salary', // PRD §6.2 day-1 variant
    spent: 'Spent',
    lifestyleLeft: 'Lifestyle left',
    beyondRoll: 'beyond your Roll',
    // PRD §6.2 money card variants; SH §10.6 / journeys J10 step 3 (I07).
    zeroPerDay: 'Your bills and planned savings use what’s left',
    updateTitle: 'Update your balance',
    updateBody: 'Tell us what’s in your bank today, so ₹ a day is right again.',
    updateAction: 'Update bank balance',
    outdatedLabel: 'Bank balance · Outdated · {{ago}}',
    outdatedSalary: 'You haven’t logged spends for a while, so we didn’t add your salary.',
    outdatedStale: 'Your balance hasn’t changed for a while. Update it to keep ₹ a day right.',
    notSetUpTitle: 'Track your salary and save for a goal',
    // PRD §6.19 "Set up your money to start tracking"; the button is PROPOSED.
    notSetUpBody: 'Set up your money to start tracking.',
    setUp: 'Set up',
    offline: 'You’re offline. Showing what we had saved.',
    error: 'Something went wrong on our side. Try again in a moment.',
    retry: 'Try again',
  },
  addBar: {
    placeholder: 'Type or say: ‘Lunch 250’',
    label: 'Add spends by typing',
    add: 'Add',
    addA11y: 'What do you want to add?',
  },
  recent: {
    title: 'Recent',
    seeAll: 'See all',
    // copy-style §9.3.
    emptyTitle: 'No spends yet',
    emptyBody: 'Add what you spent today. Log for 7 days in a row to earn 20 coins.',
    emptyAction: 'Add a spend',
  },
  entry: {
    waiting: 'Waiting to sync',
    waitingA11y: 'Saved on this phone, waiting to sync',
    rejected: 'Not saved',
    fix: 'Fix',
    edit: 'Edit',
    delete: 'Delete',
    spentA11y: '{{label}}, {{category}}, {{time}}, {{amount}} spent',
    incomeA11y: '{{label}}, {{kind}}, {{time}}, {{amount}} received',
    investedA11y: '{{label}}, {{kind}}, {{time}}, {{amount}} invested', // PROPOSED
    investment: 'Investment', // PROPOSED (categories §8.4)
    // offline-sync §6, §9: what happened + what to do (copy-style §9.2).
    reject: {
      cycle_closed: 'That month is closed. Change the date or delete this entry.',
      entry_date_in_future: 'That date is in the future. Change the date.',
      read_only_entry: 'This entry can’t be changed here.',
      tracker_not_set_up: 'Set up your money first, then try again.',
      other: 'We couldn’t save this. Check it, or delete it.',
    },
  },
  categories: {
    food: 'Food',
    eating_out: 'Eating out',
    travel: 'Travel',
    shopping: 'Shopping',
    bills: 'Bills',
    rent: 'Rent',
    family: 'Family',
    emis: 'EMIs',
    health: 'Health',
    fun: 'Fun',
    other: 'Other',
  },
  incomeKinds: {
    bonus: 'Bonus',
    freelance: 'Freelance',
    gift: 'Gift',
    refund: 'Refund',
    other: 'Other',
  },
  addSheet: {
    title: 'What do you want to add?',
    close: 'Close',
    spend: 'Add a spend',
    spendHint: 'One spend, with its category',
    many: 'Say or type many at once',
    manyHint: '‘Lunch 250, auto 80’',
    income: 'Add income',
    incomeHint: 'Bonus, freelance, gift or refund',
    investment: 'Add an investment', // PRD §6.7 (Proposed)
    investmentHint: 'SIP, RD or other long-term saving', // PROPOSED
    balance: 'Update bank balance',
    balanceHint: 'What’s in your bank today',
    statement: 'Upload bank statement', // screens.md P-StmtUpload
    statementHint: 'Find your salary, bills and pattern', // PROPOSED
    noSpend: 'No spend today',
    noSpendHint: 'Counts for your streak',
    needsInternet: 'Needs internet',
    noSpendSaved: 'Marked as a no-spend day',
    goal: 'Add money to a goal', // PRD §6.7
    goalHint: 'Pick a goal and add what you saved', // PROPOSED
    goalPickTitle: 'Which goal?', // PROPOSED
    back: 'Back', // PROPOSED
  },
  // PRD §6.6 row 3.
  goalCard: {
    setTitle: 'Set a goal',
    setBody: 'Name what you’re saving for. We’ll work out the monthly amount.', // PRD §7.2 empty
    needsInternet: 'Needs internet',
  },
  // PRD §6.6 row 5.
  upcomingBills: {
    title: 'Upcoming bills', // screens.md P-Bills source "Upcoming bills"
    seeAll: 'See all',
    empty: 'Add rent, EMIs and bills to get reminders',
    noneBeforeSalary: 'No bills due before your salary.', // PROPOSED
    add: 'Add a bill', // as P-Bills
  },
  form: {
    leftAfter: 'Left until salary after this',
    leftAfterA11y: 'Left until salary after this: {{amount}}',
    newSpend: 'Add a spend',
    newIncome: 'Add income',
    editSpend: 'Edit spend',
    editIncome: 'Edit income',
    newInvestment: 'Add an investment', // PROPOSED (PRD §6.7 row)
    editInvestment: 'Edit investment', // PROPOSED
    close: 'Close',
    amount: 'Amount',
    amountA11y: 'Amount, {{amount}}',
    note: 'What was it?',
    optional: '(optional)',
    noteHelper: 'Up to 40 characters',
    category: 'Category',
    more: 'More',
    fewer: 'Fewer',
    source: 'Where did it come from?',
    date: 'Date',
    save: 'Save',
    // The phone couldn't save it (storage full). P-Setup's words; no document has any for this.
    notSaved: 'We couldn’t save that. Please try again.', // PROPOSED
    // copy-style §9.2: say what to do.
    amountRequired: 'Enter an amount',
    amountTooSmall: 'Enter at least ₹1',
    amountTooLarge: 'Enter up to ₹10,00,000',
    noteTooLong: 'Use 40 characters or fewer',
    categoryRequired: 'Pick a category',
    sourceRequired: 'Pick where it came from',
    refundCategory: 'Which category was this for?', // PRD §6.8 (Proposed)
    refundCategoryRequired: 'Pick the category it came back to', // PROPOSED
    // accessibility §3.3: "Saved ₹250", read "Saved two hundred fifty rupees".
    saved: 'Saved {{amount}}',
    savedOffline: 'Saved. Waiting to sync',
    // notifications.md I10, after offline spends reach the server.
    caughtUp_one: 'All caught up. {{count}} spend synced.',
    caughtUp_other: 'All caught up. {{count}} spends synced.',
    updated: 'Changes saved',
    deleted: 'Deleted {{amount}}',
    undo: 'Undo',
  },
  list: {
    title: 'All entries',
    back: 'Back',
    all: 'All',
    spends: 'Spends',
    income: 'Income',
    investments: 'Investments', // conflict-log 107 C9
    empty: 'No spends here this cycle.',
    readOnly: 'This cycle has closed. You can look, but not change it.',
    error: 'Something went wrong on our side. Try again in a moment.',
    offline: 'You’re offline. Connect to the internet to see past cycles.',
    retry: 'Try again',
  },
  cycles: {
    title: 'Salary cycles',
    current: 'This cycle',
    closed: 'Closed',
    empty: 'Your first cycle is still going.',
    error: 'Something went wrong on our side. Try again in a moment.',
    offline: 'You’re offline. Connect to the internet to see past cycles.',
    retry: 'Try again',
  },
  balance: {
    needsInternet: 'Needs internet', // PRD §3.2
    title: 'Update bank balance',
    label: 'Money in your bank today',
    // PRD §6.3 helper (Proposed there; reused as PRD §6.10 says "same helper").
    helper:
      'The money you spend from: your salary account and cash. Leave out savings you’ve set aside.',
    save: 'Save',
    close: 'Close',
    tooLarge: 'Enter up to ₹50,00,000',
    required: 'Enter an amount',
    offline: 'You’re offline. Connect to the internet to update your balance.',
    error: 'Something went wrong on our side. Try again in a moment.',
    saved: 'Balance updated',
  },
} as const;
