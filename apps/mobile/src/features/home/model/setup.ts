/** P-Setup rules (PRD §6.3; contract SaveTrackerProfileRequest). */

/** ₹1,000–₹10,00,000 (PRD §6.3; contract). */
export const SALARY_MIN_PAISE = 100_000;
export const SALARY_MAX_PAISE = 100_000_000;
/** ₹0–₹50,00,000 (PRD §6.3). */
export const BALANCE_MAX_PAISE = 500_000_000;
/** SH §10.1: the 1st, with a Default tag. */
export const DEFAULT_SALARY_DAY = 1;

export type SetupError = 'salaryRequired' | 'salaryRange' | 'balanceRequired' | 'balanceTooLarge';

export function setupErrors(x: {
  askSalary: boolean;
  salary: number | null;
  balance: number | null;
}): { salary: SetupError | null; balance: SetupError | null } {
  let salary: SetupError | null = null;
  if (x.askSalary) {
    if (x.salary === null) salary = 'salaryRequired';
    else if (x.salary < SALARY_MIN_PAISE || x.salary > SALARY_MAX_PAISE) salary = 'salaryRange';
  }
  const balance: SetupError | null =
    x.balance === null
      ? 'balanceRequired'
      : x.balance > BALANCE_MAX_PAISE
        ? 'balanceTooLarge'
        : null;
  return { salary, balance };
}

/** "1st", "22nd" (English ordinals; other locales get their own when they arrive). */
export function ordinal(day: number): string {
  const teen = day % 100 >= 11 && day % 100 <= 13;
  const suffix = teen ? 'th' : (['th', 'st', 'nd', 'rd'][day % 10] ?? 'th');
  return `${day}${suffix}`;
}

/** PRD §5.7 rule 6, by the IST hour: morning 5–12, afternoon 12–17, evening 17–5. */
export function greetingPart(istHour: number): 'morning' | 'afternoon' | 'evening' {
  if (istHour >= 5 && istHour < 12) return 'morning';
  if (istHour >= 12 && istHour < 17) return 'afternoon';
  return 'evening';
}

/** The first name for the greeting: the first word of the saved name. */
export function firstName(name: string | null | undefined): string | null {
  const first = name?.trim().split(/\s+/)[0];
  return first ? first : null;
}

/**
 * Edit mode (PRD §6.3): the salary may stay empty only if it was never known; a value must be in
 * range. Returns the change to send, if any.
 */
export function salaryEdit(
  initial: number | null,
  salary: number | null,
): { error: SetupError | null; changed: boolean } {
  if (salary === null) return { error: initial === null ? null : 'salaryRequired', changed: false };
  if (salary < SALARY_MIN_PAISE || salary > SALARY_MAX_PAISE)
    return { error: 'salaryRange', changed: false };
  return { error: null, changed: salary !== initial };
}
