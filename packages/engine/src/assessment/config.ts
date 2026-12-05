/**
 * Assessment configuration. Values come from the PaisaRoll docs; where the docs are silent the engine
 * follows the live paisaroll.com engine (owner decision 2026-12-05) and the value is labelled PROPOSED
 * for business sign-off (open question Q2). Internal only: never sent to users.
 */
import { BENCHMARKS_V1, type Rules } from '../benchmarks';
import type { Bps } from '../money';

export const IDENTITY_KEYS = [
  'rookie',
  'grinder',
  'strategist',
  'money_master',
  'high_roller',
] as const;
export type IdentityKey = (typeof IDENTITY_KEYS)[number];

/** Approved identities and customer-facing lines (PR-ID §2). Names live in config (D11). */
export const IDENTITIES: Record<IdentityKey, { name: string; line: string }> = {
  rookie: { name: 'The Rookie', line: 'Your money journey begins.' },
  grinder: { name: 'The Grinder', line: 'Building your financial foundation.' },
  strategist: { name: 'The Strategist', line: 'Making smarter moves with your money.' },
  money_master: { name: 'The Money Master', line: 'Protecting and growing your wealth.' },
  high_roller: { name: 'The High Roller', line: "You've taken control of your financial game." },
};

export interface AssessmentConfig {
  rules: Rules;
  score: {
    /** PR-BRD §06 cash flow: points by mandatory ÷ reference essentials, checked in order. */
    cashflowBands: readonly { maxRatioBps: Bps; points: number }[];
    cashflowAbovePoints: number;
    cashflowWeight: number;
    healthSelfWeight: number;
    healthFamilyWeight: number;
    termWeight: number;
    emergencyWeight: number;
    investmentsWeight: number;
    lifestyle: {
      weight: number;
      withinBudget: number;
      viaRoll: number;
      excess: number;
      deficit: number;
    };
    /** PR-ID §3: score above each floor reaches the next identity (0–20, >20–40, …). */
    identityFloors: readonly [number, number, number, number];
  };
  caps: {
    /** PR-ID §3 emergency caps, in months of salary. */
    emergencyMonths: { ef1: number; ef3: number; ef6: number };
  };
  bridge: {
    /** PROPOSED (site levelquiz.js DEBT_SHARE): "high debt burden" = EMIs above this share of salary. */
    debtShareBps: Bps;
  };
}

export const ASSESSMENT_CONFIG_V1: AssessmentConfig = {
  rules: BENCHMARKS_V1.rules,
  score: {
    cashflowBands: [
      { maxRatioBps: 10_000, points: 25 },
      { maxRatioBps: 11_000, points: 20 },
      { maxRatioBps: 12_500, points: 15 },
      { maxRatioBps: 15_000, points: 10 },
    ],
    cashflowAbovePoints: 5,
    cashflowWeight: 25,
    healthSelfWeight: 10,
    healthFamilyWeight: 10,
    termWeight: 10,
    emergencyWeight: 25,
    investmentsWeight: 15,
    lifestyle: { weight: 5, withinBudget: 5, viaRoll: 3, excess: 1, deficit: 0 },
    identityFloors: [20, 40, 60, 80],
  },
  caps: { emergencyMonths: { ef1: 1, ef3: 3, ef6: 6 } },
  bridge: { debtShareBps: 3_000 },
};

/** 1-based internal level. Never leaves the engine's internal types. */
export const levelOf = (k: IdentityKey): number => IDENTITY_KEYS.indexOf(k) + 1;
export const identityAt = (level: number): IdentityKey => IDENTITY_KEYS[level - 1]!;
