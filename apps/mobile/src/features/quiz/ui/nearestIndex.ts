/**
 * The slider position closest to a typed value (ties go to the lower step). The typed value itself
 * is kept exactly; only the thumb moves (PRD §4.13 AC2).
 */
export function nearestIndex(scale: readonly number[], rupees: number): number {
  let lo = 0;
  let hi = scale.length - 1;
  if (rupees <= scale[lo]!) return lo;
  if (rupees >= scale[hi]!) return hi;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (scale[mid]! <= rupees) lo = mid;
    else hi = mid;
  }
  return rupees - scale[lo]! <= scale[hi]! - rupees ? lo : hi;
}
