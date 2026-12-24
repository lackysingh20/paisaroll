/* global __ENV */
/**
 * The admin console at ten times the staff we expect. PROPOSED, no document gives a number: 5 staff,
 * so 50 here, each opening a screen every 3 to 8 seconds with the calls the console makes for it, and
 * 10 audit exports a minute (each up to 10,000 rows). Reads must stay fast while the exports run.
 * Local only: `apps/api/test/support/admin-load.ts` stands in for IAP (load/README.md). `STAFF`,
 * `EXPORTS` (a minute) and `DURATION` change it.
 */
import exec from 'k6/execution';
import http from 'k6/http';
import { check, sleep } from 'k6';

import { baseUrl, isLocal } from '../lib/env.js';
import { SUMMARY_STATS, thresholds } from '../lib/mix.js';

/** Each screen's calls. `{id}` is a member. */
const SCREENS = [
  ['search', 'me'],
  ['user', 'user.tracker', 'user.coins', 'user.referrals', 'user.notifications'],
  ['privacy.requests'],
  ['referrals.review'],
  ['audit'],
  ['audit.member'],
  ['audit.rareAction'],
  ['config', 'config.schema'],
  ['content'],
  ['staff'],
];
const PATHS = {
  me: '/admin/me',
  search: '/admin/users/search',
  user: '/admin/users/{id}',
  'user.tracker': '/admin/users/{id}/tracker',
  'user.coins': '/admin/users/{id}/coins',
  'user.referrals': '/admin/users/{id}/referrals',
  'user.notifications': '/admin/users/{id}/notifications',
  'privacy.requests': '/admin/privacy/requests',
  'referrals.review': '/admin/referrals/review',
  audit: '/admin/audit',
  'audit.member': '/admin/audit?targetUserId={id}',
  // A handful of rows in the whole log: the filter with the most to read.
  'audit.rareAction': '/admin/audit?action=config.publish',
  config: '/admin/config',
  'config.schema': '/admin/config/schema',
  content: '/admin/content',
  staff: '/admin/staff',
};

const duration = __ENV.DURATION ?? '1m';
export const options = {
  scenarios: {
    browse: { executor: 'constant-vus', vus: Number(__ENV.STAFF ?? 50), duration, exec: 'browse' },
    exports: {
      executor: 'constant-arrival-rate',
      rate: Number(__ENV.EXPORTS ?? 10),
      timeUnit: '1m',
      duration,
      preAllocatedVUs: 10,
      exec: 'exportAudit',
    },
  },
  summaryTrendStats: SUMMARY_STATS,
  thresholds: {
    ...thresholds(Object.keys(PATHS)),
    'http_req_duration{expected_response:true}': [],
    'http_req_duration{name:audit.export}': ['p(95)<3000'],
    'http_req_failed{name:audit.export}': ['rate<0.001'],
    dropped_iterations: ['count<1'],
  },
};

const headers = () => ({
  'x-load-staff': String(exec.vu.idInTest),
  'Content-Type': 'application/json',
});

export function setup() {
  const base = baseUrl();
  if (!isLocal(base)) exec.test.abort('Local only: staging has IAP in front (load/README.md)');
  const res = http.get(`${base}/admin/referrals/review?limit=100`, { headers: headers() });
  const members = res.json('items').flatMap((r) => [r.referrerId, r.friendId]);
  return { base, members };
}

export function browse({ base, members }) {
  // People don't all arrive in the same second.
  if (exec.vu.iterationInScenario === 0) sleep(Math.random() * 5);
  const id = members[Math.floor(Math.random() * members.length)];
  const screen = SCREENS[Math.floor(Math.random() * SCREENS.length)];
  const answers = http.batch(
    screen.map((name) => ({
      method: name === 'search' ? 'POST' : 'GET',
      url: base + PATHS[name].replace('{id}', id),
      body: name === 'search' ? JSON.stringify({ userId: id }) : null,
      params: { headers: headers(), tags: { name } },
    })),
  );
  answers.forEach((r, i) => check(r, { [`${screen[i]}: 200`]: (res) => res.status === 200 }));
  sleep(3 + Math.random() * 5);
}

export function exportAudit({ base }) {
  const res = http.get(`${base}/admin/audit/export`, {
    headers: headers(),
    tags: { name: 'audit.export' },
  });
  check(res, {
    'audit.export: 10,000 rows': (r) => r.status === 200 && r.body.split('\r\n').length === 10_002,
  });
}
