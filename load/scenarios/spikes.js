/* global __ENV, open */
/**
 * The two daily spikes (testing.md §2.5): a salary-day morning and the 21:00 nudge. Each ramps
 * from the steady rate to `PEAK` (PROPOSED 3× steady) in a minute, holds 5 minutes, then falls.
 * Same thresholds and `TOKENS` as steady.js.
 */
import { SharedArray } from 'k6/data';
import exec from 'k6/execution';

import { baseUrl } from '../lib/env.js';
import { signedInCall } from '../lib/mix.js';

const tokens = new SharedArray('tokens', () => {
  if (!__ENV.TOKENS) exec.test.abort('Set TOKENS to the seed output (load/README.md)');
  return JSON.parse(open(__ENV.TOKENS));
});

const STEADY = Number(__ENV.RATE ?? 500);
const PEAK = Number(__ENV.PEAK ?? STEADY * 3);
const spike = (startTime) => ({
  executor: 'ramping-arrival-rate',
  startTime,
  startRate: STEADY,
  timeUnit: '1s',
  preAllocatedVUs: 300,
  maxVUs: 3000,
  stages: [
    { target: PEAK, duration: '1m' },
    { target: PEAK, duration: '5m' },
    { target: STEADY, duration: '1m' },
  ],
});

export const options = {
  scenarios: { salary_day_morning: spike('0s'), nudge_2100: spike('8m') },
  thresholds: {
    http_req_failed: ['rate<0.001'],
    'http_req_duration{expected_response:true}': ['p(95)<300'],
  },
};

export function setup() {
  return { base: baseUrl() };
}

export default function ({ base }) {
  signedInCall(base, tokens[exec.scenario.iterationInTest % tokens.length].accessToken);
}
