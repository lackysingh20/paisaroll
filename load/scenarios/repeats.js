/* global __ENV, open */
/**
 * Writes sent twice at the same moment, a few a second, to run beside `soak.js`: the locks and keys
 * that make a repeat safe, under load. Needs a `TOKENS` file of its own people, who nobody else
 * signs in as, and stops being useful after the 30 minutes their access tokens last.
 */
import { SharedArray } from 'k6/data';

import { baseUrl } from '../lib/env.js';
import { SUMMARY_STATS, thresholds, writeTwice } from '../lib/mix.js';

const tokens = new SharedArray('tokens', () => JSON.parse(open(__ENV.TOKENS)));

export const options = {
  scenarios: {
    repeats: {
      executor: 'constant-arrival-rate',
      rate: Number(__ENV.RATE ?? 5),
      timeUnit: '1s',
      duration: __ENV.DURATION ?? '25m',
      preAllocatedVUs: 20,
    },
  },
  summaryTrendStats: SUMMARY_STATS,
  thresholds: thresholds(['twice: entry', 'twice: deposit']),
};

export function setup() {
  return { base: baseUrl() };
}

export default function ({ base }) {
  writeTwice(base, tokens[Math.floor(Math.random() * tokens.length)]);
}
