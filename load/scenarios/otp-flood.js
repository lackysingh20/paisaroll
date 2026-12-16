/**
 * Abuse: an OTP-send flood from one IP (testing.md §2.5; auth-sessions §2.5). Passes when the
 * API's per-IP limit (AUTH_LIMITS.otpSendPerIp, 60 an hour, PROPOSED) turns sends into 429s and
 * nothing fails with a 5xx. Cloud Armor's 30 a minute per IP is checked separately on staging.
 *
 * LOCAL ONLY. On staging the API refuses test adapters (EXTERNAL_PROVIDERS), so every accepted
 * send would be a real SMS to the numbers below. Those are made up, but could belong to someone.
 */
import http from 'k6/http';
import { check } from 'k6';
import exec from 'k6/execution';
import { Counter } from 'k6/metrics';

import { baseUrl, installId, isLocal } from '../lib/env.js';

const accepted = new Counter('otp_accepted');
const limited = new Counter('otp_limited');

export const options = {
  scenarios: {
    flood: { executor: 'shared-iterations', vus: 10, iterations: 120, maxDuration: '2m' },
  },
  thresholds: {
    // The per-IP limit holds: at most 60 accepted in the hour, the rest refused.
    otp_accepted: ['count<=60'],
    otp_limited: ['count>=60'],
    'checks{check:no 5xx}': ['rate==1'],
  },
};

export function setup() {
  const base = baseUrl();
  if (!isLocal(base)) exec.test.abort('otp-flood runs against a local API only (see the header)');
  return { base };
}

export default function ({ base }) {
  const i = exec.scenario.iterationInTest;
  // Made-up numbers in the +91 6000000000 range; a new number each time so only the IP limit applies.
  const phone = `+916${String(i).padStart(9, '0')}`;
  const res = http.post(
    `${base}/auth/otp/send`,
    JSON.stringify({ phone, purpose: 'login', channel: 'sms', deviceId: installId(i) }),
    {
      // One client behind Google's load balancer: "<client>, <lb>" (core/http.ts clientIpFrom).
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.7, 10.0.0.1' },
      tags: { name: 'otp.send' },
      responseCallback: http.expectedStatuses(202, 429),
    },
  );
  if (res.status === 202) accepted.add(1);
  if (res.status === 429) limited.add(1);
  check(res, {
    'no 5xx': (r) => r.status < 500,
    '202 or 429': (r) => r.status === 202 || r.status === 429,
  });
}
