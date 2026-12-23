/**
 * Which links from outside may open which routes (security.md §7 "Deep links"; MASVS-PLATFORM-1).
 * Any app or web page can send the phone a `paisaroll://` link, so a link opens only a route named
 * here, with only the parameters named here. Everything else is dropped.
 */

const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
/** A code word, e.g. `eating_out`, `streak_7`, `money-type`. The screen decides whether it knows it. */
const SLUG = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const STEP = /^[1-5]$/;

interface LinkRoute {
  /** One pattern for each `[param]`, in order. */
  path?: RegExp[];
  /** The query parameters screens.md gives the route. Any other is left behind. */
  query?: Record<string, RegExp>;
}

/** Routes a link may open, as in `src/app` without the groups (screens.md "Routes"). */
const ROUTES: Record<string, LinkRoute> = {
  '': {},
  home: {},
  spends: { query: { view: /^(activity|insights)$/ } },
  goals: {},
  you: {},
  add: {},
  balance: {},
  bills: {},
  'bills/new': {},
  'bills/[id]': { path: [UUID] },
  categories: {},
  'check-in': {},
  'check-in/[weekId]': { path: [UUID] },
  cycles: {},
  entries: { query: { cycle: DATE, category: SLUG, bucket: SLUG, day: DATE } },
  'entry/new': { query: { type: /^(expense|income|investment)$/ } },
  'entry/[id]': { path: [UUID] },
  'goals/new': { query: { suggested: SLUG, tile: SLUG } },
  'goals/[id]': { path: [UUID] },
  'goals/[id]/edit': { path: [UUID] },
  'goals/[id]/deposit': { path: [UUID], query: { mode: /^(deposit|withdrawal)$/ } },
  'insights/bucket/[bucket]': { path: [SLUG] },
  'insights/daymap': {},
  'insights/grade': {},
  'insights/money-type': {},
  'insights/money-type/reveal': {},
  invite: {},
  level: {},
  'level-up': {},
  'monthly-read': { query: { cycle: DATE } },
  'monthly-read/[cycleId]': { path: [DATE] },
  plan: {},
  'plan/inputs': {},
  'plan/inputs/[step]': { path: [STEP] },
  quiz: { query: { step: STEP } },
  'r/[code]': { path: [/^[2-9A-HJ-NP-Z]{8}$/i] },
  rewards: {},
  'rewards/badge/[code]': { path: [SLUG] },
  'rewards/freeze': {},
  'rewards/history': {},
  'rewards/streak': {},
  'rewards/themes': {},
  setup: {},
  'share/[kind]': { path: [SLUG] },
  'statement/upload': {},
  'tools/emi': {},
  voice: {},
  'you/help': {},
  'you/help/[faqId]': { path: [SLUG] },
  'you/legal': {},
  'you/licences': {},
  'you/phone': {},
  'you/privacy': {},
  'you/privacy/delete': {},
  'you/privacy/export': {},
  'you/profile': {},
  'you/reminders': {},
  'you/salary': {},
};
export const LINK_ROUTES = Object.keys(ROUTES);

/**
 * Routes no link opens (PROPOSED): a step that only follows the one before it (sign-in, the first
 * launch, the reveal after the quiz, a statement just read), and the developers' Storybook.
 */
export const NOT_LINKED = [
  'phone',
  'otp',
  'consents',
  'profile',
  'intro',
  'welcome',
  'reveal',
  'statement/[id]/pattern',
  'statement/[id]/review',
  'storybook',
];

const MAX_LENGTH = 2048;
/** Our scheme, or the invite page's address, the only https link the app claims (app.json). */
const LINK =
  /^(?:paisaroll:\/\/\/?|https:\/\/paisaroll\.com\/(?=r\/))([^?#\s\\]*)(?:\?([^#\s]*))?(?:#\S*)?$/;

/** Fixed names first, so `goals/new` is never read as the goal "new". */
const PATTERNS = Object.entries(ROUTES)
  .map(([name, route]) => ({ parts: name.split('/'), ...route }))
  .sort((a, b) => (a.path?.length ?? 0) - (b.path?.length ?? 0));

function routeFor(parts: string[]): LinkRoute | undefined {
  return PATTERNS.find((route) => {
    if (route.parts.length !== parts.length) return false;
    let param = 0;
    return route.parts.every((name, i) =>
      name.startsWith('[') ? route.path?.[param++]?.test(parts[i]!) : name === parts[i],
    );
  });
}

/**
 * The in-app path for a link from outside, or null when it isn't one of ours. The path is built again
 * from the parts that were checked, so the router can't read the link differently.
 */
export function pathForLink(url: string): string | null {
  if (url.length > MAX_LENGTH) return null;
  const match = LINK.exec(url);
  if (!match) return null;
  const path = match[1]!.replace(/\/$/, '');
  const route = routeFor(path.split('/'));
  if (!route) return null;

  const query = new Map<string, string>();
  for (const pair of (match[2] ?? '').split('&')) {
    const [key = '', value = ''] = pair.split(/=(.*)/s);
    const allowed = Object.entries(route.query ?? {}).find(([name]) => name === key)?.[1];
    if (!allowed) continue;
    if (query.has(key) || !allowed.test(value)) return null;
    query.set(key, value);
  }
  const search = [...query].map(([key, value]) => `${key}=${value}`).join('&');
  return `/${path}${search && `?${search}`}`;
}
