/**
 * The signed-in request mix (testing.md §2.5, PROPOSED there): weighted by plan §6's estimate of
 * 3 sessions × 15 calls a day. Each iteration makes one call picked by weight.
 */
import http from 'k6/http';
import { check } from 'k6';

/** [weight, name, request]. Weights are PROPOSED; tune from production analytics. */
const MIX = [
  [10, 'config', (b, h) => http.get(`${b}/config`, { headers: h, tags: { name: 'config' } })],
  [5, 'refresh', null], // needs a refresh token per user; added with the seed (see load/README.md)
  [25, 'entries.post', null], // needs a synthetic entry body per user; added with the seed
  [
    15,
    'entries.get',
    (b, h) => http.get(`${b}/entries`, { headers: h, tags: { name: 'entries.get' } }),
  ],
  [
    15,
    'tracker.summary',
    (b, h) => http.get(`${b}/tracker/summary`, { headers: h, tags: { name: 'tracker.summary' } }),
  ],
  [
    10,
    'insights.today',
    (b, h) => http.get(`${b}/insights/today`, { headers: h, tags: { name: 'insights.today' } }),
  ],
  [10, 'goals', (b, h) => http.get(`${b}/goals`, { headers: h, tags: { name: 'goals' } })],
  [10, 'coins', (b, h) => http.get(`${b}/coins`, { headers: h, tags: { name: 'coins' } })],
].filter(([, , req]) => req !== null);

const TOTAL = MIX.reduce((s, [w]) => s + w, 0);

export function signedInCall(base, accessToken) {
  let pick = Math.random() * TOTAL;
  const [, name, req] = MIX.find(([w]) => (pick -= w) < 0) ?? MIX[0];
  const res = req(base, { Authorization: `Bearer ${accessToken}` });
  check(res, { [`${name}: 2xx`]: (r) => r.status >= 200 && r.status < 300 });
  return res;
}
