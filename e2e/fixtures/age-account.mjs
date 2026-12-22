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
