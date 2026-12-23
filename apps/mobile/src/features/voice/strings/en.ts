/** P-VoiceText (PRD §6.9), typing only for now: the mic waits for Q15. */
export const voiceEn = {
  title: 'Type it like a message',
  close: 'Close',
  field: 'Your spends',
  // interaction-pass.md VO1. At most one Hinglish example (copy-style §5 rule 2).
  tryOne: 'Try one:',
  examples: { one: 'Lunch 250', several: 'Auto 80, chai 20', hinglish: 'Aaj 240 ka lunch' },
  understood: 'PaisaRoll understood',
  // PRD §6.9 "Errors".
  noAmount: 'Add an amount', // interaction-pass.md VO2 (owner, 2026-12-23): only this, under the box
  // PRD §6.9 "Add an amount" inline (interaction-pass.md VO2). PROPOSED spoken forms.
  addAmount: 'Add an amount for {{label}}',
  amountFor: 'Amount for {{label}}, {{amount}}',
  itemNoAmount: '{{label}}, {{category}}, {{day}}',
  nothing: 'We couldn’t find an amount. Try ‘Lunch 250’.',
  // categories §9.3.
  tooOld: 'That’s before your last salary cycle. Remove it or change the words.',
  // PROPOSED limit (PRD §6.9): at most 10 items per message.
  overLimit: 'We kept the first {{count}}. Add the rest in another message.',
  checkCategory: 'Check category',
  changeCategory: 'Change category for {{label}}',
  remove: 'Remove {{label}}',
  item: '{{label}}, {{category}}, {{amount}}, {{day}}',
  categoryTitle: 'Category',
  leftAfter: 'Left until salary after this',
  save_one: 'Save {{count}} spend',
  save_other: 'Save {{count}} spends',
  saved_one: 'Saved {{count}} spend',
  saved_other: 'Saved {{count}} spends',
  fixFirst: 'Fix or remove the lines above to save.',
  // consents.md §4.4, as drafted; legal copy: plain and exact, no Hinglish (copy-style §2).
  improve: {
    title: 'Help PaisaRoll understand Hinglish better?',
    body: 'You just fixed how we read “{{text}}”. If you allow it, we save the words and the category you chose, without your name, number, amounts or account, to improve the dictionary for everyone.',
    allow: 'Allow',
    decline: 'No thanks',
  },
} as const;
