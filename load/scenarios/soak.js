/* global __ENV, open */
/**
 * A long steady run, to find what a short one can't: memory that grows, connections that aren't
 * given back, tables that slow down. The mix of steady.js at `RATE` (default 200 a second) for
 * `DURATION` (default 45m), with p95 and failures printed for each `WINDOW` minutes (default 5).
 * Needs `TOKENS` as in steady.js. Watch the server's own memory beside it (load/README.md).
 */
import { SharedArray } from 'k6/data';
import exec from 'k6/execution';

import { baseUrl } from '../lib/env.js';
import { MIX_ROUTES, SUMMARY_STATS, soakCall, thresholds } from '../lib/mix.js';

const tokens = new SharedArray('tokens', () => {
  if (!__ENV.TOKENS) exec.test.abort('Set TOKENS to the seed output (load/README.md)');
  return JSON.parse(open(__ENV.TOKENS));
});

const DURATION = __ENV.DURATION ?? '45m';
const WINDOW = Number(__ENV.WINDOW ?? 5);
/** Fixed, because each one owns its share of the people. */
const VUS = 200;

const minutes = /^(\d+)m$/.exec(DURATION);
if (!minutes) throw new Error('DURATION must be whole minutes, for example 45m');
const windows = Array.from(
  { length: Math.ceil(Number(minutes[1]) / WINDOW) },
  (_, i) => `from ${String(i * WINDOW).padStart(3, '0')}m`,
);

export const options = {
  scenarios: {
    soak: {
      executor: 'constant-arrival-rate',
      rate: Number(__ENV.RATE ?? 200),
      timeUnit: '1s',
      duration: DURATION,
      preAllocatedVUs: VUS,
      maxVUs: VUS,
    },
  },
  summaryTrendStats: SUMMARY_STATS,
  thresholds: {
    ...thresholds(MIX_ROUTES),
    ...Object.fromEntries(
      windows.flatMap((w) => [
        [`http_req_duration{window:${w}}`, ['p(95)<300']],
        [`http_req_failed{window:${w}}`, ['rate<0.001']],
      ]),
    ),
  },
};

export function setup() {
  return { base: baseUrl() };
}

export default function ({ base }) {
  const elapsed = Date.now() - exec.scenario.startTime;
  exec.vu.metrics.tags.window = windows[Math.floor(elapsed / (WINDOW * 60_000))] ?? windows.at(-1);
  soakCall(base, tokens, VUS);
}
