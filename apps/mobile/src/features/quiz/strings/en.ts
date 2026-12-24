/**
 * Quiz strings (P-Quiz1–5). Sources: PRD §4.3 labels and helpers; copy-style.md §2, §4, §9; the live
 * paisaroll.com quiz hints (`levelquiz.js`, "word for word from the BRD's screens"). Lines marked
 * PROPOSED are new wording waiting for the copy and legal review. Amounts arrive formatted by the
 * engine (copy-style §10 rule 6); `…A11y` variants get the amount in words for screen readers.
 */
export const quizEn = {
  close: 'Close',
  back: 'Back',
  next: 'Next',
  doItLater: 'Do it later',
  seeIdentity: 'See my money identity',
  /** components.md §1: the reason a disabled Next can't be pressed, shown next to it. */
  nextDisabledReason: 'Answer the question or choose Not sure to continue',
  stepOf: 'Step {{step}} of {{total}}',
  /** Screen readers hear the step count with the heading (components.md §16). */
  headingA11y: 'Step {{step}} of {{total}}. {{title}}',
  optional: '(optional)',
  notSure: 'Not sure',
  // PRD §4.3 rule 9; conflict-log 107 F2: under a question pre-filled from the server.
  prefilled: { setup: 'From your setup', quiz: 'From your quiz' },
  none: 'None',
  nothingYet: 'Nothing yet',
  amountA11y: '{{label}}, {{amount}}',
  sliderA11y: '{{label}} slider',
  errors: {
    salaryRange: 'Enter an amount from {{min}} to {{max}}',
    amountMax: 'Enter an amount up to {{max}}',
    ageRange: 'Enter your age in years, up to {{max}}',
  },
  step1: {
    title: "Let's get to know you",
    why: 'Your plan starts from your salary. In-hand means what reaches your bank after tax and PF.',
    age: {
      label: 'Age',
      preferNot: 'Prefer not to say',
    },
    city: {
      label: 'City',
      other: 'Other city',
    },
    salary: {
      label: 'Monthly in-hand salary',
      helper: 'What reaches your bank each month, after tax and PF',
    },
    extra: {
      label: 'Other regular income',
      // PROPOSED: site hint, adapted.
      helper: 'Freelance, rent or side income. Shown on its own; your plan uses your salary.',
    },
  },
  step2: {
    title: 'Where does your money go?',
    // PROPOSED
    why: 'Each month, roughly. This shows how much of your salary is already spoken for.',
    homeBills: {
      label: 'Home & bills',
      helper:
        'Rent or home-loan EMI, electricity, internet, mobile recharge, maintenance. A home-loan EMI goes here, not under loans.',
    },
    dailyNeeds: { label: 'Daily needs', helper: 'Groceries, commute, medicines' },
    family: { label: 'Family', helper: 'Money sent home or spent on family' },
    emis: { label: 'Loans & EMIs', helper: 'Other loan and card EMIs' },
    lifestyle: { label: 'Lifestyle', helper: 'Eating out, shopping, trips, subscriptions' },
    summary: '{{spent}} of {{salary}} spent · {{left}} left',
    summaryOver: '{{spent}} of {{salary}} spent · {{over}} more than your salary',
    // PROPOSED: salary unknown, total only (PRD §4.3).
    summaryNoSalary: '{{spent}} spent each month',
  },
  step3: {
    title: 'Insurance',
    // PROPOSED
    why: 'Cover keeps one big bill from undoing your savings.',
    yes: 'Yes',
    no: 'No',
    selfHealth: {
      label: 'Your own health insurance',
      helper: 'Cover through your employer counts.',
    },
    familyHealth: { label: 'Family health insurance', na: 'No family to cover' },
    term: {
      label: 'Term life insurance',
      helper: 'It pays your family if something happens to you.',
      na: 'No one depends on my income',
    },
    premium: {
      label: 'Total premium per month',
      helper: "Paying yearly? Divide by 12. Don't add this again in step 2.",
    },
  },
  step4: {
    title: 'Emergency fund',
    // PROPOSED
    why: 'Savings you can reach in a few days keep a surprise from becoming a loan.',
    label: 'Emergency fund today',
    helper: "Savings you could use within a few days. Don't count long-term investments.",
    target: 'A full emergency fund is 6 months of salary: {{amount}} for you.',
    targetA11y: 'A full emergency fund is 6 months of salary: {{amount}} for you.',
    targetNoSalary: 'A full emergency fund is 6 months of your salary.',
  },
  step5: {
    title: 'Investments',
    // PROPOSED
    why: 'What you already put away each month shapes the investing line in your plan.',
    label: 'Monthly investments',
    helper: "SIPs, PPF, NPS, RDs. Don't count your emergency fund.",
  },
  /** DIS-4 (copy-style §7), draft for legal review. */
  disInsurance: "General information only. We don't recommend any insurer or policy.",
  underAge: {
    title: 'PaisaRoll is for people 18 and over.',
    // PROPOSED
    body: "We've cleared your answers from this phone.",
  },
} as const;
