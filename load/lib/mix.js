/* global __ENV */
/**
 * The signed-in request mix (testing.md §2.5, PROPOSED there): weighted by plan §6's estimate of
 * 3 sessions × 15 calls a day. Each iteration makes one call picked by weight.
 */
import http from 'k6/http';
import { check } from 'k6';
import exec from 'k6/execution';

import { isLocal, uuid } from './env.js';

/** Percent of calls. PROPOSED; tune from production analytics. */
const REFRESH = 5;
const MIX = [
  [10, 'config', '/config'],
  [25, 'entries.post', null],
  [15, 'entries.get', '/entries'],
  [15, 'tracker.summary', '/tracker/summary'],
  [10, 'insights.today', '/insights/today'],
  [10, 'goals', '/goals'],
  [10, 'coins', '/coins'],
];
const TOTAL = MIX.reduce((s, [w]) => s + w, 0);

/** Every other signed-in read the app makes, for `scenarios/reads.js`. */
export const READS = [
  '/me',
  '/me/moments',
  '/consents',
  '/devices',
  '/notification-prefs',
  '/entitlements',
  '/profile/financial',
  '/assessment',
  '/plan/current',
  '/plan/history',
  '/tracker/profile',
  '/tracker/summary',
  '/cycles',
  '/categories/map',
  '/entries',
  '/goals',
  '/bills',
  '/statements',
  '/insights/summary',
  '/insights/today',
  '/insights/daymap',
  '/insights/year',
  '/insights/money-type',
  '/insights/report-card',
  '/insights/monthly-read',
  '/insights/monthly-reads',
  '/streak',
  '/coins',
  '/coins/history',
  '/coins/pending',
  '/badges',
  '/themes',
  '/referrals',
  '/checkins/current',
];

/**
 * The most each route's p95 may be, in ms: twice what docs/qa/load-and-performance.md measured, in
 * steps of 10 and at least 30, so ordinary noise passes and a route that got twice as slow fails.
 * They hold with one api process at up to 150 requests a second. When a route gets slower on
 * purpose, measure it again, change its line here and say why in the pull request.
 */
const ROUTE_P95 = {
  'entries.post': 70,
  'insights.today': 60,
  'tracker.summary': 40,
  coins: 40,
  '/insights/summary': 60,
  '/insights/today': 60,
  '/insights/monthly-read': 50,
  '/insights/daymap': 40,
  '/insights/money-type': 40,
  '/insights/report-card': 40,
  '/tracker/summary': 40,
  '/streak': 40,
  '/coins': 40,
};
const OTHER_P95 = 30;
/** What the network between k6 and a remote target adds to every request (load/README.md). */
const NETWORK_MS = Number(__ENV.NETWORK_MS ?? 0);
/** For a machine faster or slower than the one those figures come from (load/README.md). */
const P95_FACTOR = Number(__ENV.P95_FACTOR ?? 1);

/** The budget of testing.md §2.5 for the whole run, and for every route on its own. */
export function thresholds(names, routeP95 = () => 300) {
  const out = {
    http_req_failed: ['rate<0.001'],
    'http_req_duration{expected_response:true}': ['p(95)<300'],
    checks: ['rate>0.999'],
  };
  for (const n of names) {
    out[`http_req_duration{name:${n}}`] = [`p(95)<${routeP95(n)}`];
    out[`http_req_failed{name:${n}}`] = ['rate<0.001'];
  }
  return out;
}

/** The same with each route's own p95, for the scenarios that keep the rate even. */
export const routeThresholds = (names) =>
  thresholds(names, (n) => Math.ceil((ROUTE_P95[n] ?? OTHER_P95) * P95_FACTOR) + NETWORK_MS);

export const MIX_ROUTES = ['refresh', ...MIX.map(([, name]) => name)];
export const SUMMARY_STATS = ['count', 'med', 'p(95)', 'p(99)', 'max'];

const json = (accessToken) => ({
  Authorization: `Bearer ${accessToken}`,
  'Content-Type': 'application/json',
});

export function read(base, accessToken, name, path) {
  const res = http.get(base + path, { headers: json(accessToken), tags: { name } });
  check(res, { [`${name}: 2xx`]: (r) => r.status >= 200 && r.status < 300 });
}

/** One new expense, as the outbox sends it after a save. */
function newEntry(user) {
  const now = new Date();
  const day = new Date(now.getTime() + 5.5 * 3600_000).toISOString().slice(0, 10); // IST
  return {
    deviceId: user.installId,
    clientTime: now.toISOString(),
    outboxOldestAgeSec: 0,
    events: [
      {
        eventId: uuid(),
        op: 'entry.create',
        entityId: uuid(),
        occurredAt: now.toISOString(),
        payload: {
          type: 'expense',
          amountPaise: 100 * (10 + Math.floor(Math.random() * 490)),
          category: 'food',
          entryDate: day,
          source: 'manual',
        },
      },
    ],
  };
}

function postEntry(base, user) {
  const res = http.post(`${base}/entries`, JSON.stringify(newEntry(user)), {
    headers: json(user.accessToken),
    tags: { name: 'entries.post' },
  });
  check(res, {
    'entries.post: applied': (r) => r.status === 200 && r.json('results.0.status') === 'applied',
  });
}

/** One refresh. A refresh token works once: a caller that goes on with the user keeps the answer. */
function refresh(base, user, n) {
  const headers = { 'Content-Type': 'application/json' };
  // Every phone has its own address. Locally we can say so; elsewhere the per-IP limit applies.
  if (isLocal(base))
    headers['X-Forwarded-For'] = `10.${n >> 16}.${(n >> 8) & 255}.${n & 255}, 10.0.0.1`;
  const res = http.post(
    `${base}/auth/refresh`,
    JSON.stringify({ refreshToken: user.refreshToken, deviceId: user.installId }),
    { headers, tags: { name: 'refresh' } },
  );
  check(res, { 'refresh: 2xx': (r) => r.status === 200 });
  return res;
}

/** One call for one signed-in user. `refreshes: false` for a second scenario in the same run. */
export function signedInCall(base, tokens, { refreshes = true } = {}) {
  const i = exec.scenario.iterationInTest;
  const slot = (i * 37) % 100; // each hundred calls has every slot once, spread out
  const n = Math.floor(i / 100) * REFRESH + slot;
  if (refreshes && slot < REFRESH && n < tokens.length) return refresh(base, tokens[n], n);

  mixCall(base, tokens[Math.floor(Math.random() * tokens.length)]);
}

/** One call from the mix, refreshes left out. */
function mixCall(base, user) {
  let pick = Math.random() * TOTAL;
  const [, name, path] = MIX.find(([w]) => (pick -= w) < 0) ?? MIX[0];
  return path ? read(base, user.accessToken, name, path) : postEntry(base, user);
}

/**
 * One call for a run longer than the 30 minutes an access token lasts (`scenarios/soak.js`). The
 * same mix, but each of the `vus` k6 users owns every `vus`-th person and keeps the tokens each
 * refresh returns, as the phone does. A person untouched for `RENEW_MS` is refreshed first.
 */
const RENEW_MS = 20 * 60_000;
let own;
export function soakCall(base, tokens, vus) {
  if (!own) {
    own = [];
    for (let n = exec.vu.idInTest - 1; n < tokens.length; n += vus) {
      own.push({ ...tokens[n], n, at: exec.scenario.startTime });
    }
  }
  const user = own[Math.floor(Math.random() * own.length)];
  const share = (exec.scenario.iterationInTest * 37) % 100 < REFRESH;
  if (!share && Date.now() - user.at < RENEW_MS) return mixCall(base, user);
  const res = refresh(base, user, user.n);
  if (res.status !== 200) return;
  user.at = Date.now();
  user.accessToken = res.json('accessToken');
  user.refreshToken = res.json('refreshToken');
}

/**
 * One write sent twice at the same moment, as a phone does when an answer is lost: a new entry, or
 * ₹10 into a goal. Both must be taken, and name the same row (`scenarios/repeats.js`).
 */
export function writeTwice(base, user) {
  const headers = json(user.accessToken);
  let request = ['POST', `${base}/entries`, JSON.stringify(newEntry(user))];
  let name = 'twice: entry';
  if (Math.random() < 0.5) {
    const goals = http.get(`${base}/goals`, { headers, tags: { name: 'goals' } }).json('goals');
    const goal = goals?.find((g) => g.status === 'active');
    if (goal) {
      name = 'twice: deposit';
      headers['Idempotency-Key'] = uuid();
      const depositDate = new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10); // IST
      const deposit = { direction: 'deposit', amountPaise: 1_000, depositDate };
      request = ['POST', `${base}/goals/${goal.id}/deposits`, JSON.stringify(deposit)];
    }
  }
  const params = { headers, tags: { name } };
  const [a, b] = http.batch([
    [...request, params],
    [...request, params],
  ]);
  const written = (r) => r.json(name === 'twice: entry' ? 'results.0.entity.id' : 'deposit.id');
  check(null, {
    [`${name}: both taken`]: () => a.status < 300 && b.status < 300,
    [`${name}: written once`]: () => !!written(a) && written(a) === written(b),
  });
}
