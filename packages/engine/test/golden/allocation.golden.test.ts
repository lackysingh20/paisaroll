import { describe, expect, it } from 'vitest';
import scenariosJson from '../../../../data/benchmarks/v1/scenario-tests.json';
import { allocate } from '../../src/allocation';
import { closeRoll } from '../../src/roll';
import { rupees, toRupeesRounded } from '../../src/money';

// PR-XLSX "Scenario tests": all 16 cash-flow / Roll scenarios, inputs and expected values as the
// workbook states them. Never edit these values to make a test pass.
describe('golden: workbook scenario tests (PR-XLSX)', () => {
  it('has all 16 scenarios', () => {
    expect(scenariosJson.scenarios).toHaveLength(16);
  });

  it.each(scenariosJson.scenarios.map((s) => [s.scenario, s] as const))('%s', (_name, s) => {
    const i = s.inputs;
    const plan = allocate({
      salary: rupees(i.salary_inr),
      mandatory: rupees(i.mandatory_inr),
      emergencyOpening: rupees(i.emergency_opening_inr),
      rollOpening: rupees(i.roll_opening_inr),
    });
    const roll = closeRoll({
      opening: rupees(i.roll_opening_inr),
      contribution: plan.roll,
      spend: rupees(i.roll_spend_inr),
    });
    const inr = toRupeesRounded;
    expect({
      emergency_contribution_inr: inr(plan.emergency),
      lifestyle_inr: inr(plan.lifestyle),
      roll_contribution_inr: inr(plan.roll),
      investment_inr: inr(plan.investment),
      roll_closing_inr: inr(roll.closing),
    }).toEqual(s.expected);
    // The workbook's own computed columns: target, completion, deficit, unfunded Roll spend.
    const w = s.workbook_computed;
    expect(inr(plan.emergencyTarget)).toBe(w.emergency_target_inr);
    expect(plan.emergencyComplete).toBe(w.emergency_complete);
    expect(inr(plan.deficit)).toBe(w.deficit_inr);
    expect(inr(roll.excess)).toBe(w.unfunded_roll_spend_inr);
    // Allocation check: S + deficit − M − contributions − investment = 0
    const check =
      plan.deficit +
      rupees(i.salary_inr) -
      rupees(i.mandatory_inr) -
      plan.emergency -
      plan.lifestyle -
      plan.roll -
      plan.investment;
    expect(check).toBe(0);
  });
});
