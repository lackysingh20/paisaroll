/** WS7 Home and setup strings. Lines marked PROPOSED wait for the copy and Hinglish review. */
export const homeEn = {
  savePlan: {
    // J1 branch "Returning number" (Proposed).
    confirmTitle: 'Use these new answers for your plan?',
    confirmBody: 'Your account already has a saved plan. Your new answers would replace it.', // PROPOSED
    confirmUse: 'Use new answers',
    confirmKeep: 'Keep my saved plan', // PROPOSED
    offline:
      "You're offline. Your plan is still on this phone; we'll save it when you're back online.", // PROPOSED
    error: "We couldn't save your plan. Your answers are still on this phone.", // PROPOSED
    retry: 'Try again',
  },
  // P-Setup edit mode (PRD §6.3 last row). The confirm sheet's body is the PRD's; the rest PROPOSED.
  salaryEdit: {
    title: 'Salary and salary date',
    save: 'Save',
    dayFromNext: 'Your new salary date starts from your next salary day.',
    confirmTitle: 'Change your salary?',
    confirmBody: 'Your level updates now. Your plan changes from your next salary day.',
    keep: 'Keep my salary',
    change: 'Change salary',
    offline: "You're offline. Changes need the internet; your numbers are kept here.",
  },
  setup: {
    needsInternet: 'Needs internet', // PRD §3.2
    title: 'Set up your tracker',
    salaryLabel: 'Monthly salary (in hand)',
    salaryRequired: 'Enter your monthly salary.', // PROPOSED
    salaryRange: 'Enter an amount from ₹1,000 to ₹10,00,000.', // PROPOSED
    dayLabel: 'Salary date',
    dayValue: '{{day}} of every month',
    dayLast: 'Last day of every month', // PROPOSED: 31 is the last day (PRD §6.3)
    dayDefault: 'Default',
    dayChange: 'Change',
    dayChangeA11y: 'Change salary date',
    dayPicker: 'Pick your salary date',
    balanceLabel: 'Money in your bank today',
    balanceHelper:
      "The money you spend from: your salary account and cash. Leave out savings you've set aside.",
    balanceRequired: 'Enter the money in your bank today.', // PROPOSED
    balanceTooLarge: 'Enter an amount up to ₹50,00,000.', // PROPOSED
    info: "On your salary date we add your salary to your balance, if you've logged a spend in the last 5 days. Otherwise we'll ask you to update your balance.",
    statement: 'Set up from a bank statement',
    next: 'Next: set a goal',
    offline: "You're offline. Setting up needs the internet; your numbers are kept here.", // PROPOSED
    error: "We couldn't save that. Please try again.", // PROPOSED
    loadError: "We couldn't load your details. Please try again.", // PROPOSED
    retry: 'Try again',
  },

  home: {
    // PRD §5.7 rule 6.
    morning: 'Good morning, {{name}}',
    afternoon: 'Good afternoon, {{name}}',
    evening: 'Good evening, {{name}}',
    morningNoName: 'Good morning',
    afternoonNoName: 'Good afternoon',
    eveningNoName: 'Good evening',
    coins_one: '{{count}} coin',
    coins_other: '{{count}} coins',
    // components.md §25 accessibility.
    coinsA11y_one: '{{count}} coin. Opens rewards.',
    coinsA11y_other: '{{count}} coins. Opens rewards.',
    // components.md §25: "420 coins, 20 pending."
    coinsPendingA11y_one: '{{count}} coin, {{pending}} pending. Opens rewards.',
    coinsPendingA11y_other: '{{count}} coins, {{pending}} pending. Opens rewards.',
    coinsPending: '+{{count}} pending', // as P-Rewards
    streak_one: '{{count}}-day streak',
    streak_other: '{{count}}-day streak',
    streakStart: 'Start a streak',
    // offline-sync.md §10 row 1: today is saved on this phone and not synced yet. PROPOSED wording.
    streakSyncingA11y_one: '{{count}}-day streak. Saved on this phone, syncing.',
    streakSyncingA11y_other: '{{count}}-day streak. Saved on this phone, syncing.',
    // components.md §24 accessibility: "2 streak freezes ready."
    freezesA11y_one: '{{count}} streak freeze ready.',
    freezesA11y_other: '{{count}} streak freezes ready.',
    notSetUpTitle: 'Track your salary and save for a goal',
    setUp: 'Set up',
    findLevelTitle: 'Find your money level', // D2: the skip path's persistent card
    findLevelBody: '5 short questions turn your salary into a plan.', // PROPOSED
    findLevel: 'Find my money level',
    insightTitle: 'Today',
  },
  // P-FirstSpend (PRD §6.4; journeys J1 step 19): the example and "Day 1" are the PRD's words.
  firstSpend: {
    title: 'Try it',
    example: 'Aaj 240 ka lunch',
    exampleA11y: 'Try it: Aaj 240 ka lunch. Opens it so you can change it before saving', // PROPOSED
    skip: 'Skip',
    saved: 'Day 1 of your streak',
  },
  // P-NotifPrime: consents.md §4.2 word for word.
  reminders: {
    title: 'Want a 9pm nudge?',
    body: "If you haven't logged anything by 9pm, we'll remind you. At most 2 reminders a day, never between 10pm and 8am. Notifications never show your balance or salary.",
    turnOn: 'Turn on reminders',
    notNow: 'Not now',
    offline: "You're offline. We'll ask again next time you open the app.", // PROPOSED
    error: "We couldn't turn on reminders. We'll ask again next time.", // PROPOSED
    channel: 'Reminders', // PROPOSED: the Android notification channel's name
  },
  // The contextual card slot (journeys §4). Lines from notifications.md N11 v1 (without the month),
  // N14 v1, the streak-reset row, I08 (split in two: the reason is a sentence) and I04.
  context: {
    monthlyRead: 'Your monthly read is ready. 5 quick cards.',
    open: 'Open', // PROPOSED
    checkin: 'Your weekly check-in is ready. 2 minutes, one small win.',
    start: 'Start', // PROPOSED
    freshStart: 'New day, fresh start. Log one spend to begin a new streak.',
    levelDown: 'Your level changed to {{identity}}',
    wayBack: "Here's the way back.",
    getFreeze: 'Get a freeze', // PRD §9.2
    freezeIntro:
      'Protect your streak: a streak freeze costs {{count}} coins and covers one missed day.',
    // PROPOSED: the card has no copy of its own; this is I09's line (notifications.md).
    invite:
      'Know someone whose salary disappears by the 20th? Invite them and earn 100 coins when they set up.',
    inviteFriends: 'Invite friends', // P-You row (PRD §10.1)
    // I05 (notifications.md §2.8), word for word.
    statement: "Missed a few days? Upload a bank statement and we'll fill in the picture.",
    uploadStatement: 'Upload statement',
    notNow: 'Not now',
  },
  // P-Level (PRD §4.8). "What's stopping you" is the PRD's; the button labels are PROPOSED except
  // "Change my numbers" (screens.md) and "Find my money level" (D2).
  level: {
    title: 'Your level',
    openHint: 'Opens your level', // PROPOSED
    overline: 'Your money level',
    nextStep: 'Next step',
    stopping: "What's stopping you",
    seePlan: 'See your plan',
    changeNumbers: 'Change my numbers',
    loadError: "We couldn't load your level. Please try again.",
  },
  // P-Plan (PRD §4.6). Unmarked lines are the PRD's words.
  plan: {
    offline: 'You’re offline. Showing what we had saved.',
    cycle: 'This cycle: {{range}}', // PROPOSED
    rollTitle: 'Monthly Roll',
    rollBody: 'Roll is for unplanned lifestyle spends this month. Unused Roll carries forward.',
    rollFull: "Your Roll is full, so this month's share goes to investing.",
    opening: 'At the start', // PROPOSED
    added: 'Added this month', // PROPOSED
    used: 'Used', // PROPOSED
    closing: 'Carried forward', // PROPOSED
    leftNow: 'Left now', // PROPOSED: open cycle; closing is set at cycle close
    rowA11y: '{{label}}, {{amount}}', // PROPOSED
    // interaction-pass PL2, PROPOSED: the amounts printed under the Roll's bar.
    rollUsed: '{{amount}} used',
    rollLeft: '{{amount}} left',
    rollCarried: '{{amount}} carried forward',
    deficit: 'Your fixed costs are more than your salary. Update your plan if something changed.',
    update: 'Update your plan',
    empty: 'Find your money level to see your plan',
    noTracker: 'Set up your tracker to see your Monthly Roll.', // PROPOSED
    setUp: 'Set up your tracker',
    essentialsHint: "Shows what's in Essentials", // PROPOSED
    investingHint: 'Explains this amount', // PROPOSED
    essentialsTitle: "What's in Essentials", // PROPOSED
    // PROPOSED: the engine counts premiums in Essentials (PR-BRD §03 "M"), so the PRD's four buckets get a fifth row to add up.
    premium: 'Insurance premiums',
    investingTitle: 'Investing', // PROPOSED
    close: 'Close', // PROPOSED
    loadError: "We couldn't load your plan. Please try again.", // PROPOSED
  },
  // P-PlanInputs (PRD §4.7). Unmarked lines are the PRD's words.
  inputs: {
    needsInternet: 'Needs internet', // PRD §3.2; conflict-log 107 L2
    title: 'Update your plan', // PROPOSED: the PRD's entry label as the title
    intro: 'Tap a step to change your answers.', // PROPOSED
    openHint: 'Opens this step', // PROPOSED
    add: 'Add',
    addA11y: 'Has answers marked Not sure', // PROPOSED
    save: 'Save',
    done: 'Done', // PROPOSED
    back: 'Back', // PROPOSED
    sep: ' · ',
    age: 'Age {{years}}', // PROPOSED
    amount: '{{label}}: {{amount}}', // PROPOSED
    spends: 'Spends: {{amount}} a month', // PROPOSED
    cover: '{{label}}: {{value}}', // PROPOSED
    health: 'Health', // PROPOSED
    family: 'Family', // PROPOSED
    term: 'Term', // PROPOSED
    salary: 'Salary', // PROPOSED
    offline: "Saving needs internet. Try again when you're online.", // PROPOSED (sync §1)
    stale: 'Your answers changed on another device. Close this page and open it again to see them.', // PROPOSED
    saveError: "We couldn't save your answers. Please try again.", // PROPOSED
    loadError: "We couldn't load your answers. Please try again.", // PROPOSED
    // "Here's what changed" summary sheet (PRD §4.7).
    changedTitle: "Here's what changed",
    identityUp: 'You are now {{identity}}', // PROPOSED
    identitySame: 'You are still {{identity}}', // PROPOSED
    identityDown: 'Your level is now {{identity}}', // PROPOSED: neutral wording, no shame (rule 5)
    lineChange: '{{label}}: {{from}} → {{to}}', // PROPOSED
    lineChangeA11y: '{{label}}, from {{from}} to {{to}} a month', // PROPOSED
    noLineChange: 'Your plan lines stay the same.', // PROPOSED
    nextSalaryDay: 'A salary change shows in your tracker from your next salary day.', // PROPOSED (§4.10 rule 8)
  },
  // P-LevelUp (PRD §4.9).
  levelUp: {
    overline: 'New money level',
    title: "You're now {{identity}}",
    seeNext: "See what's next",
    done: 'Done',
    share: 'Share', // conflict-log 107 F4 (PROPOSED label)
  },
  // P-AnalyticsCard: consents.md §4.3 word for word (Proposed — legal sign-off there).
  analytics: {
    title: 'Help us improve PaisaRoll?',
    body: 'If you allow it, the app sends us usage events, like "quiz finished" or "spend added". Amounts go in ranges (for example "₹500–₹1,000"), never exact. Your name, number and email are never sent. We use this to see which features help people save and to fix confusing screens. Our analytics provider, PostHog, stores it in the EU.',
    later:
      "You can switch this off any time in You → Privacy & consents. We'll then stop and delete the events linked to your account.",
    allow: 'Allow',
    notNow: 'Not now',
    offline: "You're offline. We'll ask again next time you open the app.", // PROPOSED
  },
  // I06 (notifications.md; journeys.md §2 step 1). The two lead-ins and the coin wording are PROPOSED.
  whatChanged: {
    yesterday: 'Since yesterday: {{items}}',
    lastVisit: 'Since your last visit: {{items}}',
    synced_one: '{{count}} spend synced',
    synced_other: '{{count}} spends synced',
    coins_one: '+{{count}} coin',
    coins_other: '+{{count}} coins',
    separator: ' · ',
  },
  // Home micro-insights (PRD §8.11). All PROPOSED: the content table has no insight copy yet.
  insight: {
    days_to_salary_one: '{{count}} day to your salary.',
    days_to_salary_other: '{{count}} days to your salary.',
    streak_progress_one: "Day 1 of your streak. Log today's spends to keep it going.",
    streak_progress_other: "{{count}} days in a row. Log today's spends to keep it going.",
    roll_left: '{{amount}} left in your Monthly Roll this month.',
    next_bill: '{{name}} is due {{date}}: {{amount}}.',
    goal_progress: '{{name}}: {{pct}}% saved so far.',
    emergency_progress: 'Emergency fund: {{pct}}% saved so far.',
    days_of_work: '{{category}} so far: about {{days}} days of your salary.',
    goal_share: '{{category}} so far is {{pct}}% of your {{goal}} goal.',
    vs_usual_less: "You've spent {{pct}}% less than usual so far.",
    vs_usual_more: "You've spent {{pct}}% more than usual so far.",
    biggest_day: 'Your biggest spend day was {{date}}: {{amount}}.',
    category_jump: '{{category}} is {{pct}}% above your usual so far.',
    no_spend_days_one: '{{count}} no-spend day this month.',
    no_spend_days_other: '{{count}} no-spend days this month.',
  },
};
