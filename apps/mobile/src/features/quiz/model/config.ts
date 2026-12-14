/**
 * Quiz settings. Values marked PROPOSED wait for the owner's sign-off (WS-7 brief "Ask, don't guess";
 * PRD §14.2) and are kept here so a change is one line.
 */

/** PROPOSED (PRD §4.3 rule 8): the quiz draft is deleted after this many days without a change. */
export const DRAFT_TTL_DAYS = 30;

/** Under 18 is blocked (plan §2.3; consents.md §9). */
export const AGE_MIN = 18;
/** PROPOSED (PRD §4.3 P-Quiz1): the upper bound of an accepted age. */
export const AGE_MAX = 100;

/** Monthly in-hand salary range in rupees (SH §10.1; PRD §4.3). */
export const SALARY_MIN_INR = 1_000;
export const SALARY_MAX_INR = 10_00_000;

/** PROPOSED (PRD §4.3): the typed box accepts up to ₹10,00,000 for monthly amounts. */
export const MONTHLY_MAX_INR = 10_00_000;

/** PROPOSED: the emergency fund is a balance, not a monthly amount, so its box goes higher. */
export const EMERGENCY_MAX_INR = 10_00_00_000;

/**
 * The 15 workbook cities (PR-XLSX "City factors"), in PRD §4.3 order. City names are proper nouns and
 * are shown as written; "Other city" is a translated string.
 */
export const CITIES = [
  'Mumbai',
  'Bengaluru',
  'Pune',
  'Delhi',
  'Hyderabad',
  'Chennai',
  'Kolkata',
  'Jaipur',
  'Nagpur',
  'Surat',
  'Indore',
  'Lucknow',
  'Ajmer',
  'Satara',
  'Rewa',
] as const;
export type City = (typeof CITIES)[number];

export const STEP_COUNT = 5;
