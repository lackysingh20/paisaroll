/** App-shell strings: the tabs, the toast's Close and P-SystemGate. */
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
  // Conflict-log 107 C1: one line at the top of the four tabs while offline.
  offline: { banner: 'You’re offline. Showing what was saved.' },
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
