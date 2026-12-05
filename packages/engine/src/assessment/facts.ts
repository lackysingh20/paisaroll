/** Resolved quiz facts shared by score, caps, steps, milestone and bridge. Internal. */
import type { Allocation } from '../allocation';
import type { Paise } from '../money';
import type { Tri } from './answers';

export interface Facts {
  /** Salary; null when unknown. */
  S: Paise | null;
  /** Salary or 0: "no assessable income" when 0. */
  s: Paise;
  /** Mandatory: home + daily + family + EMIs + premium (known parts). */
  M: Paise;
  /** Basic living: home + daily + family. */
  basic: Paise;
  /** Mandatory + lifestyle. */
  spend: Paise;
  emi: Paise | null;
  lifestyle: Paise | null;
  /** A mandatory amount (home, daily, family, EMIs, premium) is unknown. */
  mandatoryIncomplete: boolean;
  /** Any expense answer or the premium is unknown. */
  expensesIncomplete: boolean;
  self: Tri;
  fam: Tri;
  term: Tri;
  E: Paise | null;
  I: Paise | null;
  /** Opening Roll from the tracker; null at quiz time. */
  Ro: Paise | null;
  refEssentials: Paise | null;
  plan: Allocation;
}
