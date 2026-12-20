/**
 * P-Intro and P-Welcome copy (PRD §4.2). Card titles and the Hinglish phrases come from the approved
 * list (copy-style.md §5; at most one per card, so card 2 asks "Where did it go?" in English). Every
 * supporting line and the welcome promise are PROPOSED until the copy review.
 */
export const introEn = {
  skip: 'Skip',
  next: 'Next',
  back: 'Back',
  cardOf: 'Card {{index}} of {{total}}',
  headingA11y: 'Card {{index}} of {{total}}. {{title}}',
  cards: {
    one: {
      title: 'Salary aayi.',
      // PROPOSED
      body: 'Every month, your salary lands in your account.',
    },
    two: {
      title: 'Salary gayi.',
      // PROPOSED
      body: "By the end of the month, it's hard to say where it all went.",
    },
    three: {
      title: "Let's roll.",
      // PROPOSED
      body: 'Five short questions turn your salary into a plan. Your answers stay on this phone.',
    },
  },
  findLevel: 'Find my money level',
  doItLater: 'Do it later',
  haveAccount: 'I already have an account',
  welcome: {
    brand: 'PaisaRoll',
    // PROPOSED (PRD §4.2)
    promise: 'Your salary, planned. Every month.',
    // PRD §4.2 (conflict-log 62). {{date}} comes formatted: "30 Jan" or "30 Jan 2027".
    deleted: 'Your account will be deleted on {{date}}. Sign in before then to keep it.',
    // PRD §4.2 (journeys J11 D, B)
    elsewhere: 'You logged in on another phone.',
    loggedOut: "You've been logged out. Log in to carry on.",
    dayMonth: '{{day}} {{month}}',
    dayMonthYear: '{{day}} {{month}} {{year}}',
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
  },
} as const;
