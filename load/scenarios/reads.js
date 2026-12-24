/* global __ENV, open */
/**
 * Every signed-in read the app makes, in equal shares, so a slow route the weighted mix leaves out
 * still shows. `RATE` (default 100 a second in total), `DURATION` (default 1m) and `TOKENS` as in
 * steady.js.
 */
import { SharedArray } from 'k6/data';
import exec from 'k6/execution';

import { baseUrl } from '../lib/env.js';
import { read, READS, routeThresholds, SUMMARY_STATS } from '../lib/mix.js';

const tokens = new SharedArray('tokens', () => {
  if (!__ENV.TOKENS) exec.test.abort('Set TOKENS to the seed output (load/README.md)');
  return JSON.parse(open(__ENV.TOKENS));
});

export const options = {
  scenarios: {
    reads: {
      executor: 'constant-arrival-rate',
      rate: Number(__ENV.RATE ?? 100),
      timeUnit: '1s',
      duration: __ENV.DURATION ?? '1m',
      preAllocatedVUs: 100,
      maxVUs: 500,
    },
  },
  summaryTrendStats: SUMMARY_STATS,
  thresholds: routeThresholds(READS),
};

export function setup() {
  return { base: baseUrl() };
}

export default function ({ base }) {
  const path = READS[exec.scenario.iterationInTest % READS.length];
  read(base, tokens[Math.floor(Math.random() * tokens.length)].accessToken, path, path);
}
