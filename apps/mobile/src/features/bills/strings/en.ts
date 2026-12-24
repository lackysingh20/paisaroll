/**
 * Bills & EMIs: P-Bills, P-BillEdit and the Mark paid sheet (PRD §6.16–§6.17). Sources in the
 * comments; every key marked PROPOSED is new wording waiting for the copy review (status file,
 * PROPOSED table). No "overdue" alarm wording (R5).
 */
export const billsEn = {
  // screens.md; copy-style §4 glossary.
  title: 'Bills & EMIs',
  close: 'Close',
  retry: 'Try again',
  error: 'Something went wrong on our side. Try again in a moment.',
  offlineList: 'You’re offline. Showing what we had saved.',
  offlineNoCopy: 'You’re offline. Connect to the internet to see your bills.',
  needsInternet: 'Needs internet',
  add: 'Add a bill', // PROPOSED (journeys J17 "Add")
  // PRD §6.16.
  due: {
    on: 'Due {{date}}',
    inDays_one: 'Due in {{count}} day',
    inDays_other: 'Due in {{count}} days',
    today: 'Due today',
    notMarkedPaid: 'Not marked paid yet',
    paid: 'Paid {{date}}', // PROPOSED
    paidNoDate: 'Paid', // PROPOSED
    skipped: 'Skipped this month', // PROPOSED
  },
  rowA11y: '{{name}}, {{amount}}, {{due}}, {{category}}',
  markPaid: 'Mark paid',
  skip: 'Skip this month',
  paidGroup: 'Paid this cycle',
  emptyTitle: 'No bills yet', // PROPOSED
  emptyBody: 'Add rent, EMIs and bills, and we’ll remind you before they’re due.',
  emiPrompt: 'You told us you pay EMIs. Add them for reminders.', // PRD §6.16 (Proposed)
  markSheet: {
    title: 'Mark {{name}} paid?', // PROPOSED
    body: 'We’ll add it as a spend in {{category}}. You can change it later.', // PROPOSED (PRD §6.16 "creates a spend in the bill's category, editable")
    amount: 'Amount paid', // PROPOSED
    amountA11y: 'Amount paid, {{amount}}', // PROPOSED
    confirm: 'Mark paid',
    cancel: 'Not now', // copy-style §6 neutral choice
    // categories.md §8.5 (conflict-log 107 C11); the category heading is PROPOSED.
    cardQuestion: 'Did you add these card spends one by one?',
    yes: 'Yes',
    no: 'No',
    cardCategory: 'Which category?',
  },
  marked: 'Marked paid', // PROPOSED toast
  skipped: 'Skipped this month', // PROPOSED toast
  offlineAction: 'You’re offline. Connect to the internet to change bills.', // copy-style §9.2
  edit: {
    newTitle: 'Add a bill', // PROPOSED (screens.md "Add / edit bill or EMI")
    editTitle: 'Edit bill', // PROPOSED
    // PRD §6.17 fields.
    name: 'Name',
    nameHelper: 'This name appears in reminders',
    nameRequired: 'Enter a name', // PROPOSED (copy-style §9.2 pattern)
    nameLength: 'Use 2 to 30 characters', // PROPOSED
    amount: 'Amount',
    amountA11y: 'Amount, {{amount}}',
    amountRequired: 'Enter an amount',
    amountTooSmall: 'Enter at least ₹1',
    amountTooLarge: 'Enter up to ₹10,00,000',
    dueDay: 'Due day',
    dueDayHelper: '31 means the last day of the month', // PROPOSED wording of PRD §6.17 "31 = last day of the month"
    dueDayRequired: 'Pick a due day', // PROPOSED
    repeat: 'Repeat monthly',
    category: 'Category',
    remind: 'Remind me',
    emiCalculator: 'EMI calculator', // screens.md name; P-BillEdit (category EMIs) → P-EMI
    save: 'Save',
    saved: 'Bill saved', // PROPOSED toast
    delete: 'Delete',
    deleteTitle: 'Delete this bill?', // PROPOSED
    deleteBody: 'Its reminders stop. Spends you already added stay.', // PROPOSED
    deleteCancel: 'Keep it',
    deleteConfirm: 'Delete',
    deleted: 'Deleted',
    offline: 'You’re offline. Connect to the internet to save this bill.', // copy-style §9.2
    notFound: 'This bill isn’t here any more.', // PROPOSED
  },
} as const;
