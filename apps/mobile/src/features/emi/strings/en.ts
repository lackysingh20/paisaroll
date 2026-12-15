/**
 * P-EMI (PRD §11; screens.md §9). Keys marked PROPOSED are new wording waiting for the copy review
 * (status file, PROPOSED table). Amounts arrive formatted (₹ on screen, words for screen readers).
 */
export const emiEn = {
  title: 'EMI calculator', // screens.md §9
  close: 'Close',
  loanType: 'Loan type', // PROPOSED (the control's accessible name)
  types: {
    // PRD §11 table headings.
    home: 'Home loan',
    personal: 'Personal loan',
    card: 'Card loan',
  },
  amount: 'Loan amount', // PROPOSED
  rate: 'Interest rate', // PROPOSED
  tenure: 'Tenure', // PROPOSED
  years_one: '{{count}} year',
  years_other: '{{count}} years',
  months_one: '{{count}} month',
  months_other: '{{count}} months',
  // components.md §4: min and max printed under the track.
  rangeA11y: 'From {{min}} to {{max}}', // PROPOSED
  amountA11y: '{{label}}, {{amount}}',
  sliderA11y: '{{label}} slider', // PROPOSED
  percent: '{{value}}%',
  percentWords: '{{value}} percent',
  amountError: 'Enter an amount from {{min}} to {{max}}', // PROPOSED
  rateError: 'Enter a rate from {{min}} to {{max}}', // PROPOSED
  // PRD §11 rule 2 (SH §9).
  monthly: 'Monthly EMI',
  interest: 'Total interest',
  payable: 'Total payable',
  noResult: 'Fix the amount or rate above to see your EMI.', // PROPOSED
  // PRD §11 rule 4; the lenders' 40% sentence is left out (owner, 2026-12-15).
  share: 'This EMI is {{percent}}% of your salary.',
  // PRD §11 rule 5 (owner, 2026-12-15).
  addReminder: 'Add as an EMI reminder',
  // copy-style §7 DIS-11.
  disclaimer: 'Estimates only. Your lender’s Key Fact Statement shows the real terms.',
};
