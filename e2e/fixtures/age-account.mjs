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
 *   paid-referral   that friend qualified after all, and the 100 coins are paid (J9, the inviter's list):
 *                   the referral and ledger rows the api writes when it pays. After `held-referral`. The
 *                   device check a friend really passes needs a real phone. Tested in
 *                   age-account-referral-paid.test.ts.
 *   freeze-used     nothing was logged the day before yesterday, and the freeze J5 bought was held by
 *                   then, so the api uses it when it closes the streak again (J18 step 2). That day's
 *                   ₹100 moves to the day before, so no total changes.
 *   late-entry      J18 step 4: a ₹100 Food spend saved on the phone at 11:50 pm that same day reaches the
 *                   server only now, always within 48 hours, so the api closes the day again as logged
 *                   and gives the freeze back. After `freeze-used`. It can't come from the phone: its date
 *                   is today, and a spend dated back never repairs a streak (step 5; offline-sync §9).
 *                   Tested in age-account-late-entry.test.ts.
 *   money-type      the open cycle began 20 days ago, with 4 more ₹100 Food spends in its first days:
 *                   11 spends over 21 days unlock the money type, Foodie (J6). After the closed
 *                   month's flows, since it replaces that cycle's plan.

 *   level-below     lane B's D3: The Rookie, ₹100s below The Grinder, so one ₹1,000 deposit to the
 *                   emergency fund raises the level (P-LevelUp). It saves J2's nightly answers again
 *                   (salary ₹60,000 after J15; own health cover No; no term or family cover to have),
 *                   for which the engine's Grinder starts at an emergency fund of ₹86,400.01, and puts
 *                   ₹86,000 in the emergency-fund goal (made if missing; target 3 months, ₹1,80,000,
 *                   so ₹1,000 more crosses no milestone). An error unless the account is The Rookie.
 *   no-fund         lane B's D1 and D4: no emergency-fund goal, own health cover Yes, nothing saved and
 *                   investments "Not sure". Only the fund then holds the level, so the start card says
 *                   "Reach ₹60,000 → The Strategist", with the Provisional chip. After `a-grade` and
 *                   before its jobs: the close works the result out from these answers. Tested in
 *                   age-account-start-card.test.ts.
 *   emis-answered   lane B's C6: the saved quiz answers EMIs ₹5,000 a month, with no bill in EMIs,
 *                   so P-Bills asks for them. A new answers version; the assessment isn't re-run.
 *   no-tracker      lane B's C2: the account is signed in with no tracker, so P-Spends' card offers
 *                   Set up. Its entries, goals and plans stay; setting up again makes a new tracker.
 *   level-at-close  J7 step 8 by the salary itself: today is the salary day again and the open plan is the
 *                   cycle that ended yesterday, as in `salary-day` (whose summary is removed), on The
 *                   Rookie, whom the close raises to The Grinder. Lifestyle is ₹10,000 against ₹6,000
 *                   planned and the emergency fund ₹1,30,000: by the engine The Rookie with no Roll to
 *                   carry, The Grinder once the closed month's own ₹3,000 Roll does. An earlier Rookie
 *                   result is the latest again, since `level-below`'s deposit raised it. Run the
 *                   salary-credit and cycle-close jobs next. Before `a-grade`. Tested in
 *                   age-account-salary-level.test.ts.
 *
 *   a-grade         conflict-log 107 C6: today is the salary day again, after four months of tracking.
 *                   The three cycles before the one that ended yesterday each hold ₹2,000 of Food, more
 *                   than that one does, so the close grades it A and awards the A Grade badge. Run the
 *                   salary-credit and cycle-close jobs next. The cycle is closed again: its first
 *                   summary (`salary-day`) is removed, so the flows that read that month come before.
 *   goal-31-days    J16 step 5: a ₹2,000 Trip goal made 31 days ago, with ₹500 added on that day, 20
 *                   and 10 days ago. ₹500 more today reaches it on its 4th deposit day, which earns the
 *                   +250 coins (PRD §7.6 rule 5). Made here, not aged from a goal of the run: the rule
 *                   needs four separate days. Its milestones are marked reached, with no coins for
 *                   them. Tested in age-account-goal-coins.test.ts. After `a-grade`, so the account was
 *                   tracking on all three days, and none of them is in a month a flow reads.
 *
 * Tested on the real schema and api: apps/api/test/integration/domain/age-account.test.ts, the three
 * PRD-gap stages in age-account-prd-gap.test.ts, and a-grade in age-account-day3.test.ts.
 *
 *   four-closes     J7 from the 4th salary day: today is the salary day again, after four full months of
 *                   tracking, each with Food ₹2,000 and Shopping (₹1,000, and ₹1,400 in the last one).
 *                   The spends already on those days are taken away, so the month's totals are these.
 *                   The close then grades the 4th month against the three before it, the first report
 *                   card with grades: Food A, Shopping D, overall B. Run the salary-credit and
 *                   cycle-close jobs next; the stage writes no summary itself. The job closes only the
 *                   cycle that ended yesterday, so the three earlier months have entries but no read.
 *                   Needs a tracker. Tested in age-account-four-closes.test.ts.
 */
import { createHmac, hkdfSync } from 'node:crypto';

const TODAY = `(now() AT TIME ZONE 'Asia/Kolkata')::date`;

/**
 * J2's quiz answers in the nightly (common/quiz.yaml with FAMILY_HEALTH na and EMERGENCY_FUND zero),
 * with J15's salary of ₹60,000: the answers the `level-below` threshold was worked out for.
 */
const J2_ANSWERS = JSON.stringify({
  age: { status: 'known', value: 30 },
  city: { status: 'known', value: 'Pune' },
  salary: { status: 'known', value: 6000000 },
  extraIncome: { status: 'known', value: 0 },
  expenses: {
    homeBills: { status: 'known', value: 1500000 },
    dailyNeeds: { status: 'known', value: 850000 },
    family: { status: 'known', value: 0 },
    emis: { status: 'known', value: 0 },
    lifestyle: { status: 'known', value: 500000 },
  },
  insurance: {
    selfHealth: { status: 'known', value: false },
    familyHealth: { status: 'not_applicable' },
    term: { status: 'not_applicable' },
    premium: { status: 'known', value: 0 },
  },
  emergencyFund: { status: 'known', value: 0 },
  monthlyInvestments: { status: 'known', value: 0 },
});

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

  'paid-referral': `
  DECLARE
    r uuid;
    c uuid;
  BEGIN
    SELECT id INTO r FROM referrals WHERE referrer_id = u AND status = 'pending_review';
    IF r IS NULL THEN RAISE EXCEPTION 'The account has no held referral'; END IF;
    INSERT INTO coin_ledger (user_id, type, reason, coins, "on", expires_on, ref, award_key)
    VALUES (u, 'earn', 'referral', 100, today, (today + interval '12 months')::date, r,
            'referral:' || r)
    RETURNING id INTO c;
    UPDATE referrals SET status = 'rewarded', coin_entry_id = c, updated_at = now() WHERE id = r;
  END;`,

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

  'late-entry': `
  INSERT INTO entries (id, user_id, type, amount_paise, category, entry_date, source,
                       occurred_at, occurred_at_corrected, received_at, updated_at)
  SELECT gen_random_uuid(), u, 'expense', 10000, 'food', today - 2, 'manual', at, at, now(), now()
  FROM (SELECT (today - 2 + time '23:50') AT TIME ZONE 'Asia/Kolkata' AS at) AS t;`,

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

  'level-below': `
  IF (SELECT identity FROM assessments WHERE user_id = u ORDER BY created_at DESC LIMIT 1)
     IS DISTINCT FROM 'rookie' THEN
    RAISE EXCEPTION 'The account is not The Rookie';
  END IF;
  INSERT INTO financial_profiles (user_id, version, answers, source)
  SELECT u, max(version) + 1, '${J2_ANSWERS}'::jsonb, 'plan_inputs'
  FROM financial_profiles WHERE user_id = u;
  DECLARE
    g uuid;
  BEGIN
    SELECT id INTO g FROM goals WHERE user_id = u AND kind = 'emergency' AND status <> 'deleted';
    IF g IS NULL THEN
      INSERT INTO goals (user_id, kind, tile, name, target_paise, opening_paise)
      VALUES (u, 'emergency', 'emergency_fund', 'Emergency fund', 18000000, 8600000);
    ELSE
      UPDATE goals SET target_paise = 18000000, status = 'active', achieved_at = NULL,
        opening_paise = 8600000 - coalesce((SELECT sum(amount_paise) FROM goal_deposits
                                            WHERE goal_id = g), 0)
      WHERE id = g;
    END IF;
  END;`,

  'level-at-close': `
  UPDATE tracker_profiles SET salary_day = extract(day FROM today), next_salary_day = NULL
  WHERE user_id = u;
  DELETE FROM monthly_summaries WHERE user_id = u;
  DELETE FROM monthly_plans WHERE user_id = u AND status <> 'open';
  UPDATE monthly_plans SET cycle_start = (today - interval '1 month')::date, cycle_end = today - 1,
    roll_opening_paise = 0, roll_contribution_paise = 300000
  WHERE user_id = u;
  IF NOT FOUND THEN RAISE EXCEPTION 'The account has no open plan'; END IF;
  INSERT INTO assessments (user_id, profile_id, trigger, identity, provisional, engine_version,
                           benchmark_version, result, internal, created_at)
  SELECT user_id, profile_id, 'plan_inputs_saved', identity, provisional, engine_version,
         benchmark_version, result, internal,
         (SELECT greatest(now(), max(created_at) + interval '1 millisecond')
          FROM assessments WHERE user_id = u)
  FROM assessments WHERE user_id = u AND identity = 'rookie' ORDER BY created_at DESC LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'The account was never The Rookie'; END IF;
  INSERT INTO financial_profiles (user_id, version, answers, source)
  SELECT u, max(version) + 1,
    jsonb_set('${J2_ANSWERS}'::jsonb, '{expenses,lifestyle,value}', '1000000'), 'plan_inputs'
  FROM financial_profiles WHERE user_id = u;
  UPDATE goals SET target_paise = 18000000, status = 'active', achieved_at = NULL,
    opening_paise = 13000000 - coalesce((SELECT sum(amount_paise) FROM goal_deposits
                                         WHERE goal_id = goals.id), 0)
  WHERE user_id = u AND kind = 'emergency' AND status <> 'deleted';
  IF NOT FOUND THEN
    INSERT INTO goals (user_id, kind, tile, name, target_paise, opening_paise)
    VALUES (u, 'emergency', 'emergency_fund', 'Emergency fund', 18000000, 13000000);
  END IF;`,

  'emis-answered': `
  IF EXISTS (SELECT 1 FROM bills WHERE user_id = u AND category = 'emis' AND deleted_at IS NULL) THEN
    RAISE EXCEPTION 'The account already has a bill in EMIs';
  END IF;
  INSERT INTO financial_profiles (user_id, version, answers, source)
  SELECT u, version + 1,
    jsonb_set(answers, '{expenses,emis}', '{"status": "known", "value": 500000}'), 'plan_inputs'
  FROM financial_profiles WHERE user_id = u ORDER BY version DESC LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'The account has no quiz answers'; END IF;`,

  'no-fund': `
  IF NOT EXISTS (SELECT 1 FROM financial_profiles WHERE user_id = u) THEN
    RAISE EXCEPTION 'The account has no quiz answers';
  END IF;
  UPDATE goals SET status = 'deleted', deleted_at = now(), updated_at = now()
  WHERE user_id = u AND kind = 'emergency' AND status <> 'deleted';
  INSERT INTO financial_profiles (user_id, version, answers, source)
  SELECT u, max(version) + 1,
    jsonb_set(jsonb_set('${J2_ANSWERS}'::jsonb, '{insurance,selfHealth,value}', 'true'),
              '{monthlyInvestments}', '{"status": "unknown"}'), 'plan_inputs'
  FROM financial_profiles WHERE user_id = u;`,

  'a-grade': `
  UPDATE tracker_profiles SET tracking_since = (today - interval '4 months')::date,
    salary_day = extract(day FROM today), next_salary_day = NULL
  WHERE user_id = u;
  DELETE FROM monthly_summaries WHERE user_id = u;
  DELETE FROM monthly_plans WHERE user_id = u AND status <> 'open';
  UPDATE monthly_plans SET cycle_start = (today - interval '1 month')::date, cycle_end = today - 1
  WHERE user_id = u;
  IF NOT FOUND THEN RAISE EXCEPTION 'The account has no open plan'; END IF;
  INSERT INTO entries (id, user_id, type, amount_paise, category, entry_date, source,
                       occurred_at, occurred_at_corrected, received_at, updated_at)
  SELECT gen_random_uuid(), u, 'expense', 200000, 'food', d, 'manual', at, at, at, at
  FROM generate_series(2, 4) AS m,
       LATERAL (SELECT (today - make_interval(months => m))::date AS d) AS s,
       LATERAL (SELECT (d + time '10:00') AT TIME ZONE 'Asia/Kolkata' AS at) AS t;`,

  'goal-31-days': `
  DECLARE
    g uuid;
    dep uuid;
    d date;
    at timestamptz;
    pct int := 0;
  BEGIN
    INSERT INTO goals (user_id, kind, tile, name, target_paise, target_date, created_at, updated_at)
    VALUES (u, 'custom', 'trip', 'Trip', 200000, (today + interval '5 months')::date,
            now() - interval '31 days', now() - interval '31 days')
    RETURNING id INTO g;
    FOREACH d IN ARRAY ARRAY[today - 31, today - 20, today - 10] LOOP
      at := (d + time '12:00') AT TIME ZONE 'Asia/Kolkata';
      pct := pct + 25;
      INSERT INTO goal_deposits (goal_id, user_id, amount_paise, deposit_date, idempotency_key, created_at)
      VALUES (g, u, 50000, d, gen_random_uuid(), at) RETURNING id INTO dep;
      INSERT INTO goal_milestones (goal_id, percent, reached_at) VALUES (g, pct, at);
      INSERT INTO entries (id, user_id, type, amount_paise, entry_date, source, occurred_at,
                           occurred_at_corrected, received_at, updated_at, goal_id, goal_deposit_id)
      VALUES (gen_random_uuid(), u, 'goal_deposit', 50000, d, 'system', at, at, at, at, g, dep);
    END LOOP;
  END;`,

  'no-tracker': `
  DELETE FROM tracker_profiles WHERE user_id = u;
  IF NOT FOUND THEN RAISE EXCEPTION 'The account has no tracker'; END IF;`,

  'four-closes': `
  UPDATE tracker_profiles SET tracking_since = (today - interval '4 months')::date,
    salary_day = extract(day FROM today), next_salary_day = NULL
  WHERE user_id = u;
  IF NOT FOUND THEN RAISE EXCEPTION 'The account has no tracker'; END IF;
  DELETE FROM monthly_summaries WHERE user_id = u;
  -- Setting up again (no-tracker) leaves the earlier open plan beside the new one.
  DELETE FROM monthly_plans WHERE user_id = u AND id IS DISTINCT FROM
    (SELECT id FROM monthly_plans WHERE user_id = u AND status = 'open'
     ORDER BY created_at DESC, cycle_start DESC LIMIT 1);
  UPDATE monthly_plans SET cycle_start = (today - interval '1 month')::date, cycle_end = today - 1
  WHERE user_id = u;
  IF NOT FOUND THEN RAISE EXCEPTION 'The account has no open plan'; END IF;
  UPDATE entries SET deleted = true, updated_at = now()
  WHERE user_id = u AND type = 'expense' AND entry_date < today AND NOT deleted;
  INSERT INTO entries (id, user_id, type, amount_paise, category, entry_date, source,
                       occurred_at, occurred_at_corrected, received_at, updated_at)
  SELECT gen_random_uuid(), u, 'expense', c.paise, c.category::category, d, 'manual', at, at, at, at
  FROM generate_series(1, 4) AS m,
       LATERAL (VALUES ('food', 200000),
                       ('shopping', CASE m WHEN 1 THEN 140000 ELSE 100000 END)) AS c (category, paise),
       LATERAL (SELECT (today - make_interval(months => m))::date AS d) AS s,
       LATERAL (SELECT (d + time '10:00') AT TIME ZONE 'Asia/Kolkata' AS at) AS t;`,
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
