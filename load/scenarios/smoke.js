/**
 * Smoke: proves the scripts and the target before a real run. A few users for 30 seconds on the
 * routes that need no sign-in. `k6 run -e BASE_URL=http://localhost:8787 load/scenarios/smoke.js`
 */
import http from 'k6/http';
import { check, sleep } from 'k6';

import { baseUrl } from '../lib/env.js';

export const options = {
  vus: 5,
  duration: '30s',
  thresholds: {
    http_req_failed: ['rate<0.001'],
    'http_req_duration{expected_response:true}': ['p(95)<300'],
  },
};

export function setup() {
  return { base: baseUrl() };
}

export default function ({ base }) {
  check(http.get(`${base}/health`, { tags: { name: 'health' } }), {
    'health 200': (r) => r.status === 200,
  });
  check(http.get(`${base}/config`, { tags: { name: 'config' } }), {
    'config 200': (r) => r.status === 200,
  });
  sleep(0.5);
}
