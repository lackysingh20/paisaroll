/** Monthly Roll lifecycle (PR-BRD §04) and cycle attribution (D5). */
import { paise, type Paise } from './money';

/**
 * Closing Roll = max(0, opening + contribution − spend). Spend beyond that is recorded separately as
 * excess: the Roll never goes negative and emergency or investment money is never withdrawn.
 */
export function closeRoll(x: { opening: Paise; contribution: Paise; spend: Paise }): {
  closing: Paise;
  excess: Paise;
} {
  const net = x.opening + x.contribution - x.spend;
  return { closing: paise(net > 0 ? net : 0), excess: paise(net < 0 ? -net : 0) };
}

export interface CycleActuals {
  essentialsPlanned: Paise;
  essentialsActual: Paise;
  lifestylePlanned: Paise;
  lifestyleActual: Paise;
  rollOpening: Paise;
  rollContribution: Paise;
}

export interface CycleAttribution {
  /** Shown separately with an "update your plan" suggestion. Never draws the Roll. */
  essentialsOverspend: Paise;
  lifestyleOverspend: Paise;
  rollDrawdown: Paise;
  /** Lifestyle overspend the Roll could not cover. */
  excess: Paise;
  rollClosing: Paise;
  usedRoll: boolean;
}

/**
 * D5: only lifestyle spend above the planned lifestyle amount draws down the Roll. Essentials
 * overspend is reported separately. Anything beyond the Roll balance is excess. Emergency and
 * investment money are never touched (this function has no access to them).
 */
export function attributeCycle(x: CycleActuals): CycleAttribution {
  const over = (a: Paise, p: Paise) => paise(a > p ? a - p : 0);
  const lifestyleOverspend = over(x.lifestyleActual, x.lifestylePlanned);
  const roll = closeRoll({
    opening: x.rollOpening,
    contribution: x.rollContribution,
    spend: lifestyleOverspend,
  });
  const rollDrawdown = paise(lifestyleOverspend - roll.excess);
  return {
    essentialsOverspend: over(x.essentialsActual, x.essentialsPlanned),
    lifestyleOverspend,
    rollDrawdown,
    excess: roll.excess,
    rollClosing: roll.closing,
    usedRoll: rollDrawdown > 0,
  };
}
