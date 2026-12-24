/* global __ENV, open */
/**
 * Steady load (testing.md §2.5): 500 requests a second for 15 minutes, p95 < 300 ms, < 0.1% failed.
 * Needs `TOKENS`: the seed's JSON file, `[{ accessToken, refreshToken, installId }]` (load/README.md).
 * Staging only after WS4's temporary resize and the generator's allow rule.
 */
import { SharedArray } from 'k6/data';
import exec from 'k6/execution';

import { baseUrl } from '../lib/env.js';
import { MIX_ROUTES, routeThresholds, signedInCall, SUMMARY_STATS } from '../lib/mix.js';

const tokens = new SharedArray('tokens', () => {
  if (!__ENV.TOKENS) exec.test.abort('Set TOKENS to the seed output (load/README.md)');
  return JSON.parse(open(__ENV.TOKENS));
});

export const options = {
  scenarios: {
    steady: {
      executor: 'constant-arrival-rate',
      rate: Number(__ENV.RATE ?? 500),
      timeUnit: '1s',
      duration: __ENV.DURATION ?? '15m',
      preAllocatedVUs: 200,
      maxVUs: 1000,
    },
  },
  summaryTrendStats: SUMMARY_STATS,
  thresholds: routeThresholds(MIX_ROUTES),
};

export function setup() {
  return { base: baseUrl() };
}

export default function ({ base }) {
  signedInCall(base, tokens);
}
