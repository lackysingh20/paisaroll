/**
 * Ages a test account by whole days in the nightly's throwaway database, for the flows that need days
 * to pass (tag `aged`): the phone and the api both stay on today's date, which the test clock can't
 * give (it moves only the server). Prints SQL for psql; it never connects to anything itself.
 *
 *   PHONE_HMAC_KEY=… node e2e/fixtures/age-account.mjs <stage> <phone> | psql -v ON_ERROR_STOP=1 …
 *
 * Stages, in the order the nightly runs them (each builds on the one before). PROPOSED:
 *   tracker-day-10  tracking began 9 days ago. With only today's entries, I05 is due (conflict-log 89).
 *   week-logged     a ₹100 Food spend on each of the 7 days before today, saved on its day; the streak
 *                   is closed again from them by the api, so the first check-in is due (PRD §9.6).
 *   salary-day      today is the account's salary day and the open plan is the cycle that ended
 *                   yesterday. Run the salary-credit and cycle-close jobs next: they write the read.
 *   held-referral   a friend's 100 referral coins wait for review (J4). The friend is any other
 *                   account of the run, so no new number signs up. Needs nothing before it.
 *   freeze-used     nothing was logged the day before yesterday, and the freeze J5 bought was held by
 *                   then, so the api uses it when it closes the streak again (J18 step 2). That day's
 *                   ₹100 moves to the day before, so no total changes.
 *   money-type      the open cycle began 20 days ago, with 4 more ₹100 Food spends in its first days:
 *                   11 spends over 21 days unlock the money type, Foodie (J6). After the closed
 *                   month's flows, since it replaces that cycle's plan.
 *
 * Tested on the real schema and api: apps/api/test/integration/domain/age-account.test.ts.
 */
import { createHmac, hkdfSync } from 'node:crypto';

const TODAY = `(now() AT TIME ZONE 'Asia/Kolkata')::date`;

const STAGES = {
  'tracker-day-10': `
  UPDATE tracker_profiles SET tracking_since = today - 9 WHERE user_id = u;`,

  'week-logged': `
  INSERT INTO entries (id, user_id, type, amount_paise, category, entry_date, source,
                       occurred_at, occurred_at_corrected, received_at, updated_at)
  SELECT gen_random_uuid(), u, 'expense', 10000, 'food', d::date, 'manual', at, at, at, at
  FROM generate_series(today - 7, today - 1, interval '1 day') AS d,
       LATERAL (SELECT (d::date + time '10:00') AT TIME ZONE 'Asia/Kolkata' AS at) AS t;
  DELETE FROM streak_days WHERE user_id = u;
  UPDATE streaks SET current = 0, last_closed_day = today - 8 WHERE user_id = u;`,

  'salary-day': `
  UPDATE tracker_profiles SET salary_day = extract(day FROM today), next_salary_day = NULL
  WHERE user_id = u;
  DELETE FROM monthly_plans WHERE user_id = u AND status <> 'open';
  UPDATE monthly_plans SET cycle_start = (today - interval '1 month')::date, cycle_end = today - 1
  WHERE user_id = u;`,

  'held-referral': `
  INSERT INTO referrals (referrer_id, friend_id, attribution, status)
  SELECT u, id, 'link', 'pending_review' FROM users
  WHERE id <> u AND id NOT IN (SELECT friend_id FROM referrals)
  ORDER BY created_at LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'No other account to be the friend'; END IF;`,

  'freeze-used': `
  UPDATE entries SET entry_date = today - 3, occurred_at = occurred_at - interval '1 day',
    occurred_at_corrected = occurred_at_corrected - interval '1 day',
    received_at = received_at - interval '1 day'
  WHERE user_id = u AND entry_date = today - 2;
  UPDATE streak_freezes SET purchased_at = now() - interval '8 days', used_for_day = NULL,
    returned_at = NULL
  WHERE user_id = u;
  IF NOT FOUND THEN RAISE EXCEPTION 'The account holds no freeze'; END IF;
  DELETE FROM streak_days WHERE user_id = u;
  UPDATE streaks SET current = 0, last_closed_day = today - 8 WHERE user_id = u;`,

  'money-type': `
  UPDATE tracker_profiles SET tracking_since = today - 20, salary_day = extract(day FROM today - 20),
    next_salary_day = NULL
  WHERE user_id = u;
  DELETE FROM monthly_plans WHERE user_id = u AND status <> 'open';
  UPDATE monthly_plans SET cycle_start = today - 20,
    cycle_end = (today - 20 + interval '1 month')::date - 1
  WHERE user_id = u;
  INSERT INTO entries (id, user_id, type, amount_paise, category, entry_date, source,
                       occurred_at, occurred_at_corrected, received_at, updated_at)
  SELECT gen_random_uuid(), u, 'expense', 10000, 'food', d::date, 'manual', at, at, at, at
  FROM generate_series(today - 20, today - 17, interval '1 day') AS d,
       LATERAL (SELECT (d::date + time '10:00') AT TIME ZONE 'Asia/Kolkata' AS at) AS t;`,
};

/** `users.phone_hmac` for a number, as the api's createPhoneHasher (apps/api/src/core/crypto.ts). */
export function phoneHmac(secret, phone) {
  const key = hkdfSync('sha256', secret, Buffer.alloc(0), 'paisaroll/phone-hmac/v1', 32);
  return createHmac('sha256', Buffer.from(key)).update(phone).digest('hex');
}

export function ageSql(stage, phoneHmacHex) {
  const body = STAGES[stage];
  if (!body) throw new Error(`Unknown stage "${stage}". Stages: ${Object.keys(STAGES).join(', ')}`);
  return `DO $$
DECLARE
  u uuid;
  today date := ${TODAY};
BEGIN
  -- STRICT: no such account is an error, not a silent no-op.
  SELECT id INTO STRICT u FROM users WHERE phone_hmac = '\\x${phoneHmacHex}';${body}
END $$;
`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [stage, phone] = process.argv.slice(2);
  const key = process.env.PHONE_HMAC_KEY;
  if (!key || !phone) throw new Error('Set PHONE_HMAC_KEY and pass <stage> <phone, +91…>');
  process.stdout.write(ageSql(stage, phoneHmac(key, phone)));
}
