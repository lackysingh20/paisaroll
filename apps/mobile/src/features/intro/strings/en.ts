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
  },
} as const;
