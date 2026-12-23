/**
 * Statements: P-StmtUpload, P-StmtPattern and P-StmtReview (PRD §6.13–§6.15; screens.md §5). Keys
 * marked PROPOSED are new wording waiting for the copy review (status file, PROPOSED table). The
 * server's and the parser's messages are shown as they come (PRD §6.13).
 */
export const statementsEn = {
  close: 'Close',
  back: 'Back',
  retry: 'Try again',
  error: 'Something went wrong on our side. Try again in a moment.', // copy-style §9.2
  offline: 'You’re offline. Connect to the internet to use your statement.', // PROPOSED
  // There is no way to fetch a statement's findings again (PROPOSED).
  gone: 'We no longer have what this statement showed. Upload it again to see it.',
  upload: {
    needsInternet: 'Needs internet', // PRD §3.2
    byHand: 'Add your spends by hand', // PRD §6.19
    title: 'Upload bank statement', // screens.md
    choose: 'Choose PDF', // PRD §6.13
    change: 'Change file', // PRD §6.13
    fileA11y: '{{name}}, {{size}}',
    size: '{{mb}} MB',
    password: 'PDF password', // PRD §6.13
    optional: '(optional)',
    passwordHelper: 'Usually your customer ID or date of birth', // PRD §6.13
    checklistTitle: 'Before you upload', // PROPOSED
    // PRD §6.13; consents §4.5.
    checklist1: 'Download from your bank app or net banking',
    checklist2: 'Last 3–6 months, PDF only',
    checklist3: 'We read it once, then delete the file',
    // consents §4.5, `statement_processing`.
    consent:
      'I allow PaisaRoll to read this statement once to find my salary, bills and spending pattern. The file is deleted right after reading, and the PDF’s file password is never saved. It won’t be shared with anyone.',
    consentMissing: 'Please tick the box so we can read this statement.', // API consent_required
    submit: 'Show my pattern', // PRD §6.13
    reading: 'Reading your statement. This can take up to 30 seconds.', // PROPOSED (§3.4 target)
    // The parser's and the API's own words, for the checks made before uploading.
    notPdf: 'Please upload your statement as a PDF.',
    tooLarge: 'This file is too big. Upload a PDF under 10 MB.',
    // copy-style §7 DIS-9.
    disclaimer:
      'We read your statement once to find patterns, then delete the file. It won’t be shared with anyone. We never ask for your net-banking password.',
  },
  pattern: {
    title: 'Your spending pattern', // screens.md
    average: 'Average monthly spend', // PRD §6.14
    months: 'Spent each month', // PROPOSED (the bar chart's name)
    partial: 'Part month', // PROPOSED (PRD §6.14: partial months labelled)
    partialA11y: '{{month}}, part month: {{amount}}', // PROPOSED
    barA11y: '{{month}}: {{amount}}',
    highest: 'Highest', // components.md §18
    summary: 'Highest in {{month}}: {{amount}}', // PROPOSED (components.md §18 summary label)
    whereItGoes: 'Where it goes', // PRD §6.14
    usual: 'Your usual spend', // PRD §6.14
    usualHelper: 'A monthly average from your statement. It’s a pattern, not a budget.', // PROPOSED (Q6)
    found: 'We found', // PRD §6.14
    salary: 'Salary', // PROPOSED
    salaryDay: '{{amount}}, paid on day {{day}}', // PROPOSED
    noSalary: 'No salary found', // PROPOSED
    billsFound: 'Bills and EMIs', // PROPOSED
    billDay: '{{amount}}, around day {{day}}', // PROPOSED
    noBills: 'No regular bills found', // PROPOSED
    mismatch: 'Some rows didn’t add up. Check what we found before using it.', // PRD §6.14
    trimmed: 'We used the latest 6 months.', // PROPOSED (parser trims longer statements)
    use: 'Use this to set up my tracker', // PRD §6.14
  },
  review: {
    title: 'Check what we found', // PRD §6.15
    intro: 'Only what you keep on is used. Your plan doesn’t change.', // PROPOSED (Q6)
    salary: 'Salary {{amount}}, paid on day {{day}}', // PROPOSED
    savedSalary: 'Your saved salary is {{amount}}', // PRD §6.15
    bill: '{{name}}, {{amount}}, day {{day}}', // PROPOSED
    balance: 'Today’s balance {{amount}}', // PROPOSED
    balanceAsk: 'What’s your balance today?', // PRD §6.15
    balanceNeeded: 'Enter your balance today', // PROPOSED
    spends: 'Also add this cycle’s spends', // PRD §6.15
    spend: '{{note}}, {{amount}} on {{date}}', // PROPOSED
    duplicate: 'Looks like you already added this', // PRD §6.15
    setupNeeds: 'To set up your tracker, keep your salary on and add your balance today.', // API words
    apply: 'Apply', // PRD §6.15
    applied: 'Added from your statement', // PROPOSED
    setUp: 'Your tracker is set up from your statement', // J10
  },
};
