/**
 * Quotes copy-match.mjs can't find in the app, and why, by the quote's own words.
 * - `ask`: the words differ, and the owner chooses (lane A's status file, 2026-12-26).
 * - `parts`: the app shows these words, from pieces the sweep can't put together.
 * - `note`: not words for the app: a rule, a source's old wording, or a feature that is off.
 */
export const KNOWN = {
  // screens.md
  'withdraw required consent': ['note', 'who the screen is for'],

  // PRD §4: quiz, reveal and level
  'with ownership, shift rent to actual mortgage EMI': ['note', 'a rule from its source'],
  'No loan means no EMI allocation': ['note', 'a rule from its source'],
  'prevent double counting insurance': ['note', 'a rule from its source'],
  '6 months of your salary': ['parts', 'inside step4.targetNoSalary'],
  'excluding emergency and Roll': ['note', 'a rule from its source'],
  'Checking your emergency fund… insurance… investing…': ['parts', 'three lines: checks.*'],
  'Your spending is under control and you have no loan repayments. Next, build your emergency fund and start investing.':
    ['parts', 'an example; reveal/model/copy.ts builds the sentence'],
  'Next: emergency fund ₹50,000 → The Strategist · about 7 months': [
    'parts',
    'milestone.text, milestone.target and the months',
  ],
  'Emergency fund ₹50,000 → The Strategist': ['parts', 'as the line above'],
  "You're The Grinder. Next: build your emergency fund to one month's salary.": [
    'ask',
    'the rings’ spoken label',
  ],

  // PRD §5: sign-in
  'Enter the code sent to +91 {number}': ['ask', 'title and line of P-OTP'],
  "That code didn't match. {n} tries left.": ['parts', 'errors.ts otpInvalid, with its count'],

  // PRD §6: Home, Spends and statements
  'Updated {time} ago': ['parts', 'updated and ago.*'],
  'Updated X ago · Edit': ['parts', 'updated, ago.* and edit'],
  '₹{x} a day · {n} days to salary': ['parts', 'perDay and daysToSalary'],
  "₹0 a day · your bills and planned savings use what's left": ['parts', 'perDay and its line'],
  'Try it: Aaj 240 ka lunch': ['parts', 'firstSpend.title and firstSpend.example'],
  '₹X beyond your Roll': ['parts', 'the amount is its own text'],
  'Budget left = 80% of salary − spent': ['note', 'what it replaced'],
  '₹6,000 of ₹15,000 · by Mar': ['parts', 'progress.savedOf and progress.by'],
  'Turn on the microphone in settings': ['ask', 'the mic waits for Q15'],
  'Upload at least 3 months': ['parts', 'the statement parser’s message, shown as it is'],
  'Applied items only': ['note', 'a rule from its source'],
  'only the summary is kept': ['note', 'a rule from its source'],

  // PRD §7: goals
  'Reach ₹50,000 → The Strategist': ['parts', 'edit.reach'],

  // PRD §8: insights
  'Cut 2 food orders a week and your phone comes 3 weeks early': ['ask', 'the goal tip'],
  'Tap any category to move it': ['note', 'what it replaced'],
  '15 days of data': ['note', 'a rule from its source'],
  'Fix one thing': ['parts', 'grade.fixOne names the category too'],
  "ends on next month's milestone": ['note', 'a rule from its source'],
  'Next: The Strategist': ['parts', 'share.next'],
  'no balance or salary': ['note', 'a rule from its source'],

  // PRD §9 and §10
  'Plus users earn 2×': ['note', 'off in V1'],
  'Shared with lenders': ['note', 'off in V1'],
  'Check my loan offers': ['note', 'off in V1'],
  'See card offers': ['note', 'off in V1'],
  'Home loans coming soon': ['note', 'off in V1'],
};
