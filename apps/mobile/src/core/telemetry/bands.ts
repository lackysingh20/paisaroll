/** events.md §3.1 `duration_band`. */
export function durationBand(ms: number): string {
  const s = ms / 1000;
  if (s < 30) return 'lt_30';
  if (s < 60) return '30_59';
  if (s < 120) return '60_119';
  if (s < 300) return '120_299';
  return '300_plus';
}

/** events.md §3.1 `was_offline_hours`. */
export function offlineHoursBand(ms: number): string {
  const h = ms / 3_600_000;
  if (h < 1) return 'lt_1';
  if (h < 6) return '1_5';
  if (h < 24) return '6_23';
  return '24_plus';
}
