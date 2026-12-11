/**
 * Slider scales: slider position → rupee value, with finer steps where most amounts sit.
 *
 * PROPOSED (components.md §0.6 S5, waiting on the owner): these are the live site's scales
 * (paisaroll.com `levelquiz.js` SC table) for parity. The PRD §4.3 alternative is one table away.
 * The slider only offers these values; the typed box accepts any whole rupee in the field's range.
 */

/** [from, to, step] in rupees. */
type Segment = readonly [number, number, number];

export type ScaleName = 'salary' | 'extra' | 'spend' | 'premium' | 'emergency' | 'investments';

/** Expands segments into every value the slider can land on, ascending, ending at the last `to`. */
export function buildScale(segments: readonly Segment[]): readonly number[] {
  const out: number[] = [];
  for (const [from, to, step] of segments) for (let v = from; v < to; v += step) out.push(v);
  const last = segments[segments.length - 1];
  if (last) out.push(last[1]);
  return out;
}

export const SCALES: Record<ScaleName, readonly number[]> = {
  salary: buildScale([
    [5_000, 1_00_000, 1_000],
    [1_00_000, 2_00_000, 2_500],
    [2_00_000, 5_00_000, 10_000],
    [5_00_000, 10_00_000, 25_000],
  ]),
  extra: buildScale([
    [0, 50_000, 500],
    [50_000, 2_00_000, 2_500],
  ]),
  spend: buildScale([
    [0, 50_000, 500],
    [50_000, 1_00_000, 1_000],
    [1_00_000, 3_00_000, 5_000],
  ]),
  premium: buildScale([
    [0, 10_000, 100],
    [10_000, 30_000, 500],
  ]),
  emergency: buildScale([
    [0, 1_00_000, 1_000],
    [1_00_000, 10_00_000, 10_000],
    [10_00_000, 50_00_000, 50_000],
  ]),
  investments: buildScale([
    [0, 25_000, 250],
    [25_000, 1_00_000, 1_000],
    [1_00_000, 3_00_000, 5_000],
  ]),
};
