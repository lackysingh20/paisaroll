/** Typed loader for the vendored paisaroll.com engine (test-only). */
import { createRequire } from 'node:module';

export interface SiteReference {
  band: 'Below Affordable' | 'Affordable' | 'Comfortable' | 'Premium' | null;
  anchors: [number, number, number] | null;
  essentials: number | null;
  benchmarkAvailable: boolean;
  extrapolated: boolean;
  flags: string[];
}

export interface SiteEngine {
  reference(age: number, city: string | null, salary: number | null): SiteReference;
  calculate(input: unknown): Record<string, unknown>;
  allocate(
    salary: number,
    mandatory: number,
    emergencyOpening: number,
    rollOpening: number,
  ): Record<string, unknown>;
  rollClose(
    opening: number,
    contribution: number,
    spend: number,
  ): { closing: number; excess: number };
}

export const site = createRequire(import.meta.url)('./site/identity-engine.cjs') as SiteEngine;
