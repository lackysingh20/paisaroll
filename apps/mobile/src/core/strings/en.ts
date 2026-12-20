/**
 * App-shell strings (tabs and placeholder screens). PLACEHOLDER copy until
 * docs/product/copy-style.md lands; feature teams replace the placeholder screens.
 */
export const shellEn = {
  common: {
    loading: 'Loading',
    close: 'Close',
  },
  tabs: {
    home: 'Home',
    spends: 'Spends',
    goals: 'Goals',
    you: 'You',
  },
  home: {
    emptyTitle: 'Your day shows up here',
    emptyBody: "Add a spend and you'll see your ₹ a day and what's left until salary.",
  },
  spends: {
    emptyTitle: 'No spends yet',
    emptyBody: 'Add what you spent today. It takes a few seconds.',
  },
  goals: {
    emptyTitle: 'No goals yet',
    emptyBody: "Your goals will show up here. We'll suggest one to start with.",
  },
  you: {
    emptyTitle: 'Your profile and settings',
    emptyBody: 'Your plan, reminders and privacy choices will live here.',
  },
  flows: {
    quiz: 'Money level quiz',
    reveal: 'Your money level',
    monthlyRead: 'Your month',
    checkIn: 'Weekly check-in',
    stubBody: 'This screen is still being built.',
  },
  // P-SystemGate (PRD §12.1). Admin-editable copy (A-09) isn't delivered to the app yet.
  gate: {
    updateTitle: 'Update PaisaRoll to keep going', // PRD §12.1
    updateBody: 'This version can’t be used any more. The update keeps your data.', // PROPOSED
    update: 'Update', // PROPOSED
    pausedTitle: 'PaisaRoll is taking a short break. Your data is safe. Try again soon.', // PRD §12.1
    pausedBody: 'We’ll be back shortly.', // PROPOSED
    retry: 'Try again', // PROPOSED
  },
} as const;
