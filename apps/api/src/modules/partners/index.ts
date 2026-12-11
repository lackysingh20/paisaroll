/**
 * Phase 2 partner interfaces (master plan C6; product rule 9): types only. No implementation, no
 * network calls, no partner names. Every call needs the matching consent (`credit_bureau`,
 * `lender_sharing`) checked by the caller, and partner products appear only after 3 months of
 * saving, clearly labelled. Amounts are integer paise.
 */

/**
 * The bureau's report, kept opaque until Phase 2 defines what we read from it. Whatever it holds,
 * users never see a numeric score from us (product rule 1).
 */
export interface CreditReport {
  fetchedAt: Date;
  report: unknown;
}

export interface CreditBureauAdapter {
  /** Needs a live `credit_bureau` consent. */
  fetchReport(input: { userId: string; consentId: string }): Promise<CreditReport>;
}

export interface LenderOffer {
  offerId: string;
  /** What the user would borrow and repay, in paise. */
  principalPaise: number;
  totalRepayablePaise: number;
  tenureMonths: number;
  /** The lender's own wording. We never name a product ourselves, rank or recommend (rule 6). */
  label: string;
}

export interface LenderAdapter {
  /** Needs a live `lender_sharing` consent. */
  listOffers(input: { userId: string; consentId: string }): Promise<LenderOffer[]>;
}

export interface CardOffer {
  offerId: string;
  label: string;
  /** Annual fee in paise; 0 for none. */
  annualFeePaise: number;
}

export interface CardOffersAdapter {
  listOffers(input: { userId: string }): Promise<CardOffer[]>;
}
