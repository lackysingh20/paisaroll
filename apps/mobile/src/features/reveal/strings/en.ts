/**
 * P-Reveal and P-HowCalc copy (PRD §4.4–§4.5). Sources, by key:
 * - identity, provisional, DIS-1/2/3/5/6/7, obstacle lines: copy-style.md §3, §3.1 and §8 (fixed or
 *   already "Adapted"; §3.1 still needs business sign-off).
 * - reason.*, steps.*: the live site's wording (identity-engine.js capText and steps, vendored in
 *   packages/engine/test/parity/site), unchanged except second-person fixes and "plan" for
 *   "budget" (copy-style §4 glossary; owner decision E5, conflict-log 107).
 * - milestone: PRD §4.4 row 7 ("Next: emergency fund ₹50,000 → The Strategist · about 7 months").
 * Every key marked PROPOSED is new wording that waits for the copy review. Amounts arrive formatted
 * (₹ on screen, words for screen readers: copy-style.md §10.6).
 */
export const revealEn = {
  checks: {
    emergency: 'Checking your emergency fund…',
    insurance: 'Checking your insurance…',
    investing: 'Checking your investing…',
    announce: 'Checking your emergency fund, insurance and investing',
    skip: 'Skip',
  },
  identity: {
    heading: 'You are {{identity}}',
    provisional: 'Provisional',
    provisionalHint: 'Opens your Not sure answers to add them', // PROPOSED (journeys J3 step 5)
  },
  ladder: {
    a11y: 'Money levels: {{levels}}.',
    here: "You're here",
    hereA11y: "you're here",
    short: {
      rookie: 'Rookie',
      grinder: 'Grinder',
      strategist: 'Strategist',
      money_master: 'Money Master',
      high_roller: 'High Roller',
    },
  },
  reason: {
    confirm: "We couldn't confirm your {{what}}.",
    noSalary: 'We need your monthly in-hand salary to work out your identity.',
    noIncome: "There's no regular salary in your plan yet.",
    basic_living: 'Your home, daily and family costs are more than your salary.',
    overspend: "You're spending more than your salary each month.",
    self_health: "You don't have your own health insurance yet.",
    term: "People rely on your income and term cover isn't in place yet.",
    family_health: "Your family doesn't have health cover yet.",
    unconfirmed: "Some answers are still missing, so we can't confirm the top identity yet.",
    ef1: "Your emergency fund is below one month's salary.",
    ef3: "Your emergency fund is below 3 months' salary.",
    ef6: "Your emergency fund is below 6 months' salary.",
    // PROPOSED: the site lists the user's own answers here, which the result doesn't carry (D-12).
    highRoller: 'Your emergency fund, your cover and your investing are all in place.',
    fallback: 'Knowing your numbers is the first step.',
  },
  what: {
    self_health: 'own health insurance',
    term: 'term insurance',
    family_health: "family's health cover",
    // PRD §4.13 AC3 ("Confirm your emergency fund"); the site says "emergency savings".
    emergency: 'emergency fund',
    health: 'health cover',
    investments: 'monthly investments',
    // PROPOSED
    unconfirmed: 'missing answers',
  },
  plan: {
    title: 'Your monthly plan',
    essentials: 'Essentials',
    emergency: 'Emergency',
    lifestyle: 'Lifestyle',
    roll: 'Monthly Roll',
    investment: 'Investing',
    rowA11y: '{{label}}, {{amount}} a month',
    deficit: 'Your fixed costs are {{amount}} more than your salary.',
    // PROPOSED
    extra: "Your other income of {{amount}} a month isn't part of this plan yet.",
    // PROPOSED
    noSalary: 'Add your monthly in-hand salary to see your plan.',
  },
  missing: {
    title: 'What you might be missing',
    deficit: "Your salary can't cover your monthly expenses yet.",
    essentials: 'Basic needs are taking most of your salary.',
    debt: 'Loan repayments are eating into your salary.',
    health: 'Medical bills could disrupt your plans.',
    term: 'Your family would need support if something happened to you.',
    emergency: 'Unexpected expenses could undo your progress.',
    investing: "Your money isn't growing as fast as it could.",
    lifestyle: 'Unplanned purchases are using up your spare money.',
    unplanned: 'Spends money without a clear monthly plan.',
    crossed: "You're at the top level. Keep it this way.",
  },
  steps: {
    // PROPOSED
    title: 'Your next steps',
    // interaction-pass LV1, PROPOSED. startFund keeps P-Level's and P-Goals' wording.
    buttons: {
      startFund: 'Start your emergency fund',
      addMoney: 'Add money',
      addAnswer: 'Add my answer',
      haveCover: 'I have cover now',
    },
    confirm: {
      title: 'Confirm your {{what}}',
      reason: "We couldn't confirm your {{what}}.",
      action: 'Check your records and update your answer.',
    },
    deficit: {
      title: 'Close your monthly gap',
      reasonFixed: 'Your fixed costs alone are {{gap}} more than your salary each month.',
      reason: "You're spending {{amount}} more than your salary each month.",
      action:
        'Free up {{amount}} a month by trimming your biggest costs, without borrowing to fill the gap.',
    },
    essentials: {
      title: 'Ease your fixed costs',
      reason:
        'Your fixed monthly costs are {{amount}} above the suggested level for your age and salary.',
      action: 'Review your biggest bill or EMI to free up {{amount}} a month.',
    },
    health: {
      title: 'Protect your health',
      reasonSelf: "You don't have your own health insurance yet.",
      reasonFamily: "Your family doesn't have health insurance yet.",
      reasonBoth: "You and your family don't have health insurance yet.",
      action:
        'Compare health plans and pick cover that fits your plan; add the premium to your monthly costs.',
    },
    term: {
      title: 'Add term life cover',
      reason: "People rely on your income and term cover isn't in place yet.",
      action:
        "Get a term plan quote sized to your family's needs; add the premium to your monthly costs.",
    },
    emergency: {
      title: 'Build your emergency fund',
      reason: 'Your emergency fund covers {{months}} months of salary; the goal is 6 ({{target}}).',
      action: 'Set aside {{monthly}} a month in a separate savings account.',
      actionNone: 'Start a small fixed transfer on salary day once your costs fit.',
    },
    investments: {
      title: 'Grow your monthly investing',
      reason: 'Your plan has room to invest {{capacity}} a month.',
      reasonCurrent:
        'Your plan has room to invest {{capacity}} a month; you invest {{current}} now.',
      action: 'Set up an automatic monthly investment of {{amount}} on salary day.',
      actionRaise: 'Raise your monthly investing by {{amount}} on salary day.',
    },
    lifestyle: {
      title: 'Keep lifestyle within plan',
      reason: 'Lifestyle spends are {{amount}} above your {{budget}} lifestyle plan.',
      action:
        'Use your Monthly Roll for one-off treats and trim {{amount}} from regular lifestyle spends.',
    },
    roll: {
      title: 'Restart your Monthly Roll',
      reason: 'Your Monthly Roll is empty, so surprises have no buffer.',
      action: 'Free up {{amount}} a month to refill your Roll.',
    },
    grow: {
      title: 'Keep growing your wealth',
      reasonComplete:
        'Your emergency fund is complete, so more of your surplus can work for long-term goals.',
      reason: 'Regular investing is what builds wealth over time.',
      action: 'Review your investments once a year and step them up when your salary rises.',
    },
  },
  milestone: {
    text: 'Next: {{target}} → {{identity}}',
    a11y: 'Next: {{target}}, to reach {{identity}}',
    eta: ' · about {{count}} months',
    etaOne: ' · about a month',
    etaA11y: ', in about {{count}} months',
    etaOneA11y: ', in about a month',
    // PRD §4.4 row 7 (Proposed)
    freeUp: 'Free up some money each month to start.',
    stay: 'Keep your plan steady.',
    and: ' and ',
    // Target phrases. ef* is PRD §4.4; the rest are PROPOSED.
    target: {
      ef: 'emergency fund {{amount}}',
      basic_living: 'home, daily and family costs down by {{amount}} a month',
      overspend: 'spending down by {{amount}} a month',
      self_health: 'your own health insurance',
      term: 'term life cover',
      family_health: 'health cover for your family',
      unconfirmed: 'your missing answers',
      no_income: 'your monthly in-hand salary',
      confirm: 'confirm your {{what}}',
      keepGoing: 'keep following your plan',
    },
  },
  actions: {
    save: 'Save my plan',
    done: 'Done',
    // PRD §4.4 row 9 (label PROPOSED, conflict-log 41)
    share: 'Share on WhatsApp',
    change: 'Change my numbers',
    startAgain: 'Start again',
    howCalc: 'How we calculated this',
  },
  share: {
    // P-Share identity variant (PRD §8.10). All PROPOSED.
    label: 'My money identity',
    next: 'Next: {{identity}}',
    message: 'My money identity on PaisaRoll: {{identity}}. {{line}}',
  },
  startAgain: {
    title: 'Start again?',
    // PROPOSED
    body: 'This clears your answers from this phone and takes you back to the first question.',
    confirm: 'Start again',
    cancel: 'Keep my answers',
  },
  howCalc: {
    title: 'How we calculated this',
    close: 'Close',
    // PROPOSED (PRD §4.5; wording needs professional and legal review, Q5)
    levelTitle: 'Your money identity',
    levelBody:
      'We look at how much of your salary your essentials take, your health and term cover, your emergency fund, your investing and your lifestyle spends. The gap that holds you back most decides your identity.',
    planTitle: 'Your monthly plan',
    planBody:
      "Essentials come first. Up to 15% of your salary goes to your emergency fund until you have 6 months' salary saved. Lifestyle gets up to 10%. Your Monthly Roll gets 5%, or 10% once your emergency fund is full, and stops growing at one month's salary. What's left is what you could invest.",
    referenceTitle: 'Reference costs',
    referenceBody: 'Reference costs for cities other than Mumbai are still being checked.',
  },
  disclaimers: {
    general:
      'PaisaRoll is a money-habits coach. It is not a bank, NBFC or SEBI-registered investment adviser, and nothing in the app is investment advice.',
    estimates:
      'Plans, levels and ₹ a day are estimates based on what you enter. Your real numbers may differ.',
    investing:
      "This is how much you could afford to put away each month. We don't suggest any particular fund, stock or product.",
    provisional:
      'Some answers are "Not sure", so this result is provisional. Add them any time to firm it up.',
    city: 'Reference amounts for {{city}} are still being checked, so treat them as a guide.',
    outsideRange:
      "We don't have reference amounts for this yet, so your plan uses your own numbers.",
  },
  error: {
    // Title: PRD v1 §4.11. Body and the "missing" strings: PROPOSED.
    title: "We couldn't work this out",
    body: 'Your answers are still saved on this phone.',
    retry: 'Try again',
    missingTitle: 'Your answers are no longer on this phone',
    missingBody: 'Answer the 5 questions again to see your money identity.',
    missingAction: 'Find my money level',
  },
} as const;
