/**
 * Insights: P-Insights, P-Bucket, P-CategoryMap, P-DayMap, P-MoneyType, P-MoneyTypeReveal, P-Grade
 * and P-Share (PRD §8). Sources in the comments; every key marked PROPOSED is new wording waiting
 * for the copy review. Amounts arrive formatted (₹ on screen, words for screen readers). No score,
 * threshold or rank in any line (CLAUDE.md §6 rule 1); grades are letters only (copy-style §4).
 */
export const insightsEn = {
  segment: {
    label: 'Spends view', // PROPOSED tab-list label
    activity: 'Activity', // components.md §5 "Activity · Insights"
    insights: 'Insights',
  },
  retry: 'Try again',
  needsInternet: 'Needs internet', // PRD §3.2
  close: 'Close',
  back: 'Back',
  // copy-style §9.2.
  error: 'Something went wrong on our side. Try again in a moment.',
  offline: 'You’re offline. Connect to the internet to see your insights.', // PROPOSED
  offlineCached: 'You’re offline. Showing what we had saved.',
  loading: 'Loading your insights', // PROPOSED
  buckets: {
    // categories.md §3.
    home_bills: 'Home & bills', // E7 (conflict-log 107)
    daily_needs: 'Daily needs',
    family: 'Family',
    loans_emis: 'Loans & EMIs',
    lifestyle: 'Lifestyle',
  },
  header: {
    // PRD §8.2 row 1.
    spent: '{{amount}} spent so far',
    less: '{{pct}}% less than last month',
    more: '{{pct}}% more than last month',
    same: 'Same as last month', // PROPOSED (0% change)
  },
  plan: {
    title: 'Your plan this month', // PROPOSED
    // components.md §17: the line under each bar.
    line: 'Planned {{planned}} · Spent {{spent}}',
    spentOnly: 'Spent {{spent}}', // PROPOSED: no plan amount
    // categories.md §6.3 and §7.
    within: 'Within plan',
    over: '{{amount}} over plan',
    rollCovered: 'Roll covered {{amount}}',
    beyondRoll: '{{amount}} more than your Roll',
    noPlan: 'No plan amount yet',
    folded: 'Nothing planned or spent: {{buckets}}', // interaction-pass.md IN3
    updatePlan: 'Update your plan',
    a11y: '{{bucket}}. Spent {{spent}}. Planned {{planned}}. {{status}}', // PROPOSED spoken form
    a11yNoPlan: '{{bucket}}. Spent {{spent}}. {{status}}', // PROPOSED spoken form
    open: 'Opens this bucket', // PROPOSED hint
    // PRD §8.2 no-plan state; categories.md §3 note 4.
    findLevel: 'Find your money level to see your plan',
    findLevelAction: 'Find your money level',
  },
  roll: {
    // PRD §8.2 row 3; categories.md §7.
    title: 'Monthly Roll',
    available: 'Available',
    used: 'Used',
    left: 'Left',
    beyond: '{{amount}} more than your Roll this month',
  },
  moneyType: {
    title: 'Your money type', // PROPOSED card title
    // PRD §8.2 row 4.
    locked: 'Your money type unlocks after 10 spends',
    soFar: 'So far this month', // PRD §8.6
    also: 'Also: {{type}}', // PROPOSED wording for the "also" type
    inARow: '{{count}} months in a row', // engine-spec §13.5 step 4
    grade: 'Grade {{grade}}', // PROPOSED grade chip
    open: 'Opens how your money type is decided', // PROPOSED hint
    how: 'How it’s decided', // PROPOSED
    // PROPOSED: PRD §8.6 "how the type is decided, in words", without thresholds.
    howBody:
      'We look at this cycle’s spends: what you saved, when you spent, what on and how. Saving habits count first. It can change until salary day, then it stays.',
    history: 'Your last 6 months', // PROPOSED
    historyEmpty: 'Your past money types will show here.', // PROPOSED
    historyA11y: '{{month}}, {{type}}',
  },
  // SH §12.7 names (config values per copy-style §10 rule 11; no config key exists yet). The
  // proposed renames (copy-style §6) wait for sign-off, so the SH names show.
  types: {
    super_saver: 'Super Saver',
    on_track_saver: 'On-Track Saver',
    comeback_kid: 'Comeback Kid',
    weekend_spender: 'Weekend Spender',
    payday_splurger: 'Payday Splurger',
    night_owl: 'Night Owl',
    early_spender: 'Early Spender',
    foodie: 'Foodie',
    shopaholic: 'Shopaholic',
    traveller: 'Traveller',
    auto_pay_fan: 'Auto-Pay Fan',
    little_by_little: 'Little-by-Little',
    big_ticket: 'Big-Ticket Buyer',
    steady_planner: 'Steady Planner',
    balanced: 'Balanced',
  },
  // Proof lines: SH §12.7 (engine-spec §13.5 table), kept kind; PROPOSED where re-worded.
  proof: {
    super_saver: 'You saved {{amount}} this month', // PROPOSED (re-based on the plan)
    on_track_saver_one: 'A goal deposit every week, {{count}} week running', // PROPOSED
    on_track_saver_other: 'A goal deposit every week, {{count}} weeks running', // PROPOSED
    comeback_kid: '{{pct}}% less than your usual',
    weekend_spender: 'Weekends cost {{ratio}}× weekdays',
    payday_splurger: '{{pct}}% of Lifestyle spends in the first 5 days', // PROPOSED (re-based)
    night_owl: '{{pct}}% of spends after 10 pm', // PROPOSED form of "1 in 3 spends after 10 pm"
    early_spender: 'Spent big early, tight at month end',
    foodie: 'Food was {{pct}}% of your spends',
    shopaholic: '{{amount}} on shopping',
    traveller: 'Travel took {{pct}}% of your spends',
    auto_pay_fan_one: '{{count}} subscription, {{amount}}',
    auto_pay_fan_other: '{{count}} subscriptions, {{amount}}',
    little_by_little: '{{count}} small spends add up to {{amount}}',
    big_ticket: 'One {{amount}} buy this month',
    steady_planner: 'Every bucket within plan', // PROPOSED (re-based "All 3 buckets healthy")
    balanced: 'No big swings this month',
  },
  // PROPOSED: the one-line description on the money-type share card (PRD §8.10); no amounts.
  describe: {
    super_saver: 'Saving comes first, and it shows.',
    on_track_saver: 'Steady deposits, week after week.',
    comeback_kid: 'Spending less than usual, and on the way up.',
    weekend_spender: 'Weekdays steady, weekends for fun.',
    payday_splurger: 'Salary day is treat day.',
    night_owl: 'Most spends happen after dark.',
    early_spender: 'Big start to the month, calm finish.',
    foodie: 'Good food is worth it.',
    shopaholic: 'Loves a good buy.',
    traveller: 'Always on the move.',
    auto_pay_fan: 'Subscriptions keep life running.',
    little_by_little: 'Small spends, many of them.',
    big_ticket: 'One big buy, carefully chosen.',
    steady_planner: 'Spending right where the plan says.',
    balanced: 'No big swings. Nice and even.',
  },
  tiles: {
    title: 'Worth knowing', // PROPOSED section title
    // PRD §8.2 too-little-data; copy-style §9.3.
    locked: 'Add a few more spends to unlock your insights',
    open: 'Opens these spends', // PROPOSED hint
  },
  goalTip: {
    // PRD §8.2 row 6 ("Cut 2 food orders a week and your phone comes 3 weeks early"). PROPOSED:
    // GoalTip carries no goal name, so "your goal".
    weeks_one: 'Cut 2 {{category}} spends a week and your goal comes {{count}} week early',
    weeks_other: 'Cut 2 {{category}} spends a week and your goal comes {{count}} weeks early',
    byDate: 'Cut 2 {{category}} spends a week and your goal comes by {{date}}',
  },
  links: {
    // PRD §8.2 rows 7–9.
    dayMap: 'Day by day',
    yourMonth: 'Your month so far',
    pastMonths: 'Past months', // conflict-log 107 C5
    reportCard: 'Report card',
  },
  // copy-style §7 DIS-1.
  dis1: 'PaisaRoll is a money-habits coach. It is not a bank, NBFC or SEBI-registered investment adviser, and nothing in the app is investment advice.',
  bucket: {
    // PRD §8.3.
    period: 'Show spends for', // PROPOSED tab-list label
    week: 'Week',
    month: 'Month',
    year: 'Year',
    weekNote: 'Last 7 days', // PROPOSED
    yearNote_one: 'Over the last month', // PROPOSED: the Year total covers the cycles listed
    yearNote_other: 'Over the last {{count}} months', // PROPOSED
    yearTitle: 'Month by month', // PROPOSED chart title for the Year view
    planned: 'Planned {{amount}}',
    inside: 'What’s inside',
    insideEmpty: 'No spends in this bucket yet.', // PROPOSED
    spends_one: '{{count}} spend',
    spends_other: '{{count}} spends',
    rowA11y: '{{category}}, {{amount}}, {{spends}}',
    // PRD §8.3 "18% more than usual · 14 spends" (vs own 3-cycle average, SH §12.6).
    usualMore: '{{pct}}% more than usual',
    usualLess: '{{pct}}% less than usual', // PROPOSED
    usualSame: 'About usual', // PROPOSED: under half a percent either way
    withUsual: '{{usual}} · {{spends}}',
    withUsualA11y: '{{usual}}, {{spends}}', // PROPOSED spoken form
    seeEntries: 'See entries', // interaction-pass.md IN2; also a category row's hint
    move: 'Move a category to another bucket', // interaction-pass.md IN1
    months: 'Last 3 months', // PROPOSED chart title
    monthsSummary: 'Highest in {{month}}: {{amount}}', // components.md §18 pattern
    highest: 'Highest', // components.md §18
    soFar: 'So far', // PROPOSED: the open cycle's bar
    // interaction-pass.md IN2: the selected bar's full amount.
    selected: '{{month}}: {{amount}}',
    selectedSoFar: '{{month}}: {{amount}} so far',
  },
  map: {
    // PRD §8.4; categories.md §5.
    title: 'Categories and buckets', // screens.md P-CategoryMap
    intro: 'Changes count from this cycle. Past months keep their buckets.', // PROPOSED (categories §5 rule 3)
    rowA11y: '{{category}}, in {{bucket}}', // PROPOSED
    change: 'Change bucket', // PROPOSED hint
    pick: 'Which bucket should {{category}} count in?', // PROPOSED
    save: 'Save',
    cancel: 'Cancel',
    reset: 'Reset to default', // categories §5 rule 5
    resetTitle: 'Reset every category?', // PROPOSED
    resetBody: 'Every category goes back to its usual bucket from this cycle.', // PROPOSED
    resetConfirm: 'Reset',
    keep: 'Keep my buckets', // PROPOSED
    moveTitle: 'Move {{category}}?', // PROPOSED
    // categories §5 rule 6 (exact example: "Moving Fun to Daily needs means extra Fun spends won't use your Roll this month.").
    outOfLifestyle:
      'Moving {{category}} to {{bucket}} means extra {{category}} spends won’t use your Roll this month.',
    intoLifestyle:
      'Moving {{category}} to Lifestyle means extra {{category}} spends can use your Roll this month.', // PROPOSED mirror of rule 6
    move: 'Move it', // PROPOSED
    saved: 'Buckets updated', // PROPOSED
    // categories §5 rule 2: changing the map needs internet.
    offline: 'You’re offline. Connect to the internet to move categories.', // PROPOSED
  },
  dayMap: {
    // components.md §22.
    title: 'Your month, day by day',
    weekdays: { d0: 'S', d1: 'M', d2: 'T', d3: 'W', d4: 'T', d5: 'F', d6: 'S' },
    listView: 'List view',
    calendarView: 'Calendar view', // PROPOSED
    // Legend words (PRD §8.5 "a legend with words"; components.md §22 "Less … More").
    noSpend: 'No-spend day',
    nothingLogged: 'Nothing logged',
    less: 'Less',
    more: 'More',
    band: {
      light: 'light spending day', // PROPOSED
      medium: 'medium spending day', // PROPOSED
      dark: 'high spending day', // components.md §22
    },
    future: 'Coming up', // PROPOSED
    today: 'Today, {{day}}', // PROPOSED spoken prefix for today's cell
    // components.md §22: "Saturday 28 November: high spending day, one thousand four hundred twenty rupees. Opens that day's spends."
    cellA11y: '{{day}}: {{band}}, {{amount}}',
    cellPlain: '{{day}}: {{state}}',
    opens: 'Opens that day’s spends',
    // Facts (PRD §8.5): no-spend days vs last cycle, biggest weekday average, biggest day. PROPOSED wording.
    facts: 'What stood out', // PROPOSED
    noSpendDays_one: '{{count}} no-spend day this cycle',
    noSpendDays_other: '{{count}} no-spend days this cycle',
    lastCycle: '{{count}} last cycle',
    biggestDay: 'Biggest day: {{day}}, {{amount}}',
    biggestWeekday: 'Most on {{weekday}}s: {{amount}} on average',
    weekdayChart: 'Average spend by weekday', // components.md §18
    weekdaySummary: 'Highest on {{weekday}}: {{amount}}', // components.md §18
    weekdayBar: '{{weekday}}, {{amount}}',
    highest: 'Highest',
    empty: 'Your days will fill in as you log spends.', // PROPOSED
    weekdayNames: {
      d0: 'Sunday',
      d1: 'Monday',
      d2: 'Tuesday',
      d3: 'Wednesday',
      d4: 'Thursday',
      d5: 'Friday',
      d6: 'Saturday',
    },
    monthNames: {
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
    longDay: '{{weekday}} {{day}} {{month}}',
  },
  grade: {
    // PRD §8.8.
    title: 'Report card',
    intro: 'Each category against your own usual spend from your last 3 months.', // PROPOSED
    building: 'Building your baseline', // conflict-log 32
    buildingBody_one: 'Your first report card comes after {{count}} more salary day.', // PROPOSED
    buildingBody_other: 'Your first report card comes after {{count}} more salary days.', // PROPOSED
    overall: 'Overall grade',
    overallA11y: 'Overall grade: {{grade}}',
    soFar: 'So far this month',
    categories: 'By category', // PROPOSED
    categoryA11y: '{{category}}, grade {{grade}}, {{amount}}',
    fixOne: 'Fix one thing: {{category}}', // SH §12.8 "Fix one thing"
    fixOneHint: 'Opens these spends', // PROPOSED
    // Spoken forms of the letters, so "B+" isn't read as "B".
    spoken: {
      A: 'A',
      'A-': 'A minus',
      'B+': 'B plus',
      B: 'B',
      'B-': 'B minus',
      'C+': 'C plus',
      C: 'C',
      D: 'D',
    },
  },
  reveal: {
    // PRD §8.7.
    label: 'Meet your money type', // screens.md P-MoneyTypeReveal
    share: 'Share',
    seeInsights: 'See my insights',
  },
  share: {
    // PRD §8.10; components.md §29.
    title: 'Share preview', // screens.md P-Share
    brand: 'PaisaRoll',
    moneyTypeLabel: 'My money type', // PROPOSED
    footer: 'paisaroll.com · Not financial advice.', // copy-style §7 DIS-12
    send: 'Share',
    previewA11y: 'Share card: {{text}}',
    message: 'My money type on PaisaRoll: {{type}}. {{line}} {{footer}}', // PROPOSED
    unknown: 'This card isn’t ready yet.', // PROPOSED: identity card not built
  },
  story: {
    // components.md §28 "Card 2 of 5" and its Next and Back buttons.
    next: 'Next',
    back: 'Back',
    headingA11y: 'Card {{index}} of {{total}}. {{title}}',
  },
  read: {
    // PRD §8.9; the name is a placeholder (Q4).
    title: 'Your month',
    share: 'Share', // conflict-log 107 F4 (PROPOSED label)
    soFar: 'So far this month',
    lateEntries: 'Updated with late entries', // conflict-log 63
    // A short first cycle: journeys J7's wording (owner, 2026-12-23).
    covered_one: 'Your first month was short, so this read covers {{count}} day.',
    covered_other: 'Your first month was short, so this read covers {{count}} days.',
    offline: 'You’re offline. Connect to the internet to see your month.', // PROPOSED
    empty: 'Your month will fill in as you log spends.', // PROPOSED
    // Card 1. PRD: "You saved ₹2,500 for your phone"; the goal's own name is used as typed.
    savedFor: 'You saved {{amount}} for {{goal}}',
    saved: 'You saved {{amount}}', // PROPOSED: no goal named
    logged_one: 'You logged on {{count}} day this month',
    logged_other: 'You logged on {{count}} days this month',
    // Card 2.
    numbers: 'Your month in numbers',
    spent: 'Spent',
    biggestDay: 'Biggest day',
    topCategory: 'Top category',
    noSpendDays: 'No-spend days',
    withinPlan: '{{within}} of {{planned}} buckets within plan',
    rollCarried: '{{amount}} of your Roll carries into {{month}}',
    investments: 'Investments aren’t counted as spends. They’re in your entries.', // PROPOSED
    entries: 'See all entries', // PROPOSED
    // Card 3.
    lastMonth: 'Last month: {{grade}}', // PROPOSED
    // Card 5.
    nextMonth: 'Next month',
    levelTeaser: 'Something changed in your money level…',
    // Journeys J7 "not enough data for a full read".
    short: 'Log a few more spends next month for a fuller read',
    done: 'Done',
  },
} as const;
