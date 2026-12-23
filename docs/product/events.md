# Analytics events (V1)

> Status: V1 product spec. Adapted from Shugyo §19 to PaisaRoll's journey, with the KPIs from plan §3. Tool: PostHog Cloud EU, autocapture and session replay **off**, no PII, amounts banded (plan §6 stack). Crash-free sessions come from Sentry, not from these events. Admin/staff actions go to the audit log, never to product analytics.
>
> Owners: WS3 (client SDK wiring, common properties, consent gating), WS7/WS8 (client events in their features), WS6/WS2 (server events), WS9 (funnel dashboards and QA of the tracking plan).

## 1. Naming convention

1. `object_action`, snake_case, past tense: `entry_added`, `quiz_step_completed` (SH §19 style).
2. One event per meaningful action, not per tap. Screen visits use a single `screen_viewed` event with `screen_id` (P-IDs from `screens.md`), not one event per screen.
3. Property names are snake_case; enums are lower-case snake_case strings; booleans are `true/false`.
4. Server-authoritative facts (account created, coins, streaks, referrals, level changes, cycle close) are emitted **by the server** so they're counted once even with offline clients (plan §6 offline sync). They are marked `src: server`.
5. Every event carries `event_version` (integer). Changing an event's meaning means a new version, never a silent change.
6. The tracking plan (this file) is the contract: an event not listed here must not be sent. WS9 checks the live stream against it.

## 2. Common properties (every event)

| Property | Type | Notes |
|---|---|---|
| `distinct_id` | string | Pseudonymous **user UUID**, set only after the user allows analytics (§3.5). Never phone, name or email. There is no install ID and no pre-sign-up PostHog identity (`compliance/consents.md` §10 option A). |
| `session_id` | string | Client session (30 min inactivity) |
| `screen_id` | string | Current P-ID, e.g. `P-Home` (SH §19 `screen_id`) |
| `platform` | enum | `android`, `ios` |
| `app_version` | string | e.g. `1.0.3` (SH §19) |
| `build_channel` | enum | `development`, `preview`, `production` |
| `os_version` | string | Major version only, e.g. `14` |
| `locale` | enum | `en-IN` in V1 |
| `theme` | enum | `light`, `dark` (follows phone, plan D8) |
| `plan_tier` | enum | `free` in V1; `plus` exists for when the flag turns on (SH §19 `plan`) |
| `has_quiz` | bool | Quiz completed at least once |
| `identity` | enum | `none`, `rookie`, `grinder`, `strategist`, `money_master`, `high_roller`. Codes only, never numbers (plan §3 rule 1). |
| `provisional` | bool | Current assessment is provisional |
| `cycle_day` | int | Day of the salary cycle (1–31), when the tracker is set up |
| `online` | bool | Network state when the event was created |
| `client_ts` | timestamp | Device time, IST offset; server adds `received_ts` |
| `event_version` | int | See §1.5 |

## 3. PII and privacy rules

1. **Never send:** phone number (even hashed), name, email, OTP, tokens, IP-derived location (IP capture disabled in PostHog), device advertising ID, free text (entry notes, goal names, bill names, search text), statement contents or bank account details, exact rupee amounts, exact age, date of birth, referral codes of other users, friend identities.
2. **Amounts are banded** using the bands in §3.1. Coin counts are not money and may be exact.
3. **Age** is sent as the workbook band (`18_21`, `22_24`, `25_27`, `28_30`, `31_35`, `36_40`, `41_45`, `46_50`, `51_60`, `60_plus`, `unknown`).
4. **City** is sent as one of the 15 supported city codes (workbook "City factors") or `other` / `unknown`.
5. **Consent gating** follows `compliance/consents.md` §10 option A (**Proposed — legal sign-off**):
   - **Before sign-up (intro → quiz → reveal):** nothing goes to PostHog. The app sends **anonymous step counters** to our own API: the step name (the event names marked ⓐ below) and the IST date only, with no user ID, device ID or install ID, no properties, and no IP stored with the counter.
   - **After sign-up:** PostHog starts only after the user taps **Allow** on the one-time analytics card shown after tracker setup (P-AnalyticsCard; consents.md §4.3) or turns analytics on in P-Privacy. Default is off. Without it the client sends nothing to PostHog.
   - **Withdrawing** in P-Privacy calls `posthog.optOut()` at once; the delete job removes the person and events (consents.md §7, proposed ≤ 30 days).
   - Consent changes are online-only (consents.md §8).
6. Server events (`src: s`) go to PostHog with the user UUID only when analytics is allowed. They always feed the first-party aggregate tables (§6), which hold counts only.
7. Retention in PostHog: 12 months (**Proposed**). Account deletion also deletes that `distinct_id`'s person and events in PostHog (WS2 delete job).
8. KPIs therefore come from two places: first-party aggregates (every user, counts only) and PostHog (consenting users, richer properties). Dashboards label which source each number uses.

### 3.1 Bands

| Band set | Values |
|---|---|
| `amount_band` (spends, deposits, bills, targets) | `lt_100`, `100_499`, `500_999`, `1k_4k` (₹1,000–4,999), `5k_9k`, `10k_24k`, `25k_49k`, `50k_99k`, `1l_plus` |
| `salary_band` | `lt_25k`, `25k_50k`, `50k_1l`, `1l_2l`, `2l_plus`, `unknown` (matches the site's early-access income chips) |
| `balance_band` | `lt_5k`, `5k_24k`, `25k_99k`, `1l_plus` |
| `duration_band` (seconds) | `lt_30`, `30_59`, `60_119`, `120_299`, `300_plus` |
| `streak_band` (days) | `1`, `2_6`, `7_13`, `14_29`, `30_59`, `60_plus` |
| `age_days` band (days since the entry's date) | `0`, `1_6`, `7_29`, `30_plus` |
| `rate_band` (interest rate, whole percent) | `lt_10`, `10_14`, `15_19`, `20_24`, `25_29`, `30_plus` |
| `was_offline_hours` band (hours) | `lt_1`, `1_5`, `6_23`, `24_plus` |

## 4. Event catalogue

`src`: `c` = client, `s` = server. "Trigger" is the exact moment of sending.

### 4.1 App and platform

| Event | src | Trigger | Properties |
|---|---|---|---|
| `app_opened` | c | App comes to foreground (cold or warm) | `source` (`organic`, `push`, `deep_link`), `notification_id` (if push), `cold_start` bool, `cold_start_ms` band |
| `screen_viewed` | c | A screen or sheet becomes visible | `screen_id`, `entry` (previous screen_id; null for the first screen after launch) |
| `error_shown` | c | An error state or banner is shown | `screen_id`, `error_code` (enum from the API/error catalogue), `retryable` bool |
| `offline_banner_shown` | c | First time per session the offline banner appears | — |
| `system_gate_shown` | c | Force-update or maintenance screen shown | `kind` (`force_update`, `maintenance`) |
| `root_warning_shown` | c | Rooted-phone warning shown (Android only, Play Integrity; warn only, plan §8; conflict-log 107, C12) | — |
| `sync_completed` | c | Outbox flushed after being non-empty | `entries_n`, `duration_band`, `was_offline_hours` band |
| `sync_failed` | c | Outbox push fails after retries | `reason` (`network`, `auth`, `conflict`, `server`) |
| `sync_prediction_mismatch` | c | After a push, the server's coins or streak differ from the phone's guess for today (offline-sync §10); one event per value that differs, a count only | `field` (`coins`, `streak`) |

### 4.2 A. Intro, quiz, reveal, plan, level

ⓐ **Anonymous counter events.** Before sign-up, only these names are sent, as bare counters (name + IST date, no properties, §3.5): `intro_viewed`, `intro_completed`, `quiz_started`, `quiz_step_completed` (one counter per step: `quiz_step_completed_1` … `_5`), `quiz_skipped`, `quiz_completed`, `quiz_blocked_under_18`, `reveal_viewed`, `reveal_cta_tapped_save_plan`. Signed-in users who allowed analytics (for example retaking the quiz from Home) send the full events with the properties below.

| Event | src | Trigger | Properties |
|---|---|---|---|
| `intro_viewed` | c | Each intro card shown | `card_index` (1–3) |
| `intro_completed` | c | Intro left | `skipped` bool, `exit` (`quiz`, `do_it_later`, `log_in`) |
| `quiz_started` | c | Step 1 first shown in a run | `entry` (`intro`, `welcome`, `home_card`, `level`, `plan_inputs`), `is_retake` bool |
| `quiz_step_completed` | c | Next tapped on a step | `step` (1–5), `unknown_count`, `input_methods` (list: `slider`, `box`, `chip`), `duration_band`; step 1 adds `age_band`, `city`, `salary_band`, `extra_income_given` bool; step 3 adds `self_health`, `family_health`, `term` (`yes`, `no`, `unknown`, `na`), `premium_given` bool |
| `quiz_back_tapped` | c | Back on a quiz step | `from_step` |
| `quiz_skipped` | c | "Do it later" tapped (plan D2) | `at_step` (0 = intro) |
| `quiz_completed` | c | "See my money identity" tapped with valid answers | `unknown_count`, `duration_band` |
| `quiz_blocked_under_18` | c | Under-18 block shown (plan §2.3) | — |
| `reveal_viewed` | c | Identity hero shown | `identity`, `provisional`, `obstacle_code` (PR-BR §2 priority 1–8), `deficit` bool, `staging_skipped` bool |
| `reveal_section_viewed` | c | Section scrolled into view | `section` (`plan`, `missing`, `next_steps`, `milestone`) |
| `how_calculated_opened` | c | "How we calculated this" opened | `from` (`reveal`, `plan`) |
| `reveal_cta_tapped` | c | Any reveal CTA | `cta` (`save_plan`, `share`, `change_numbers`, `start_again`, `done`) |
| `plan_viewed` | c | P-Plan shown | `provisional`, `deficit` bool |
| `plan_inputs_saved` | c | Edited answers saved in P-PlanInputs | `fields_changed` (list of field keys), `unknowns_resolved` count |
| `assessment_recalculated` | s | Engine run stored a new assessment | `trigger` (`quiz`, `inputs_edited`, `salary_change`, `ef_deposit`, `ef_withdrawal`, `cycle_close`, `statement_applied`), `identity_before`, `identity_after`, `provisional_before`, `provisional_after`, `engine_version`, `benchmark_version` |
| `level_changed` | s | Identity differs from the previous assessment | `direction` (`up`, `down`), `from`, `to` |
| `level_up_viewed` | c | P-LevelUp shown | `from`, `to`, `source` (`monthly_read`, `inputs`, `deposit`) |
| `level_viewed` | c | P-Level shown | `obstacle_code` |
| `share_card_created` | c | Share sheet completed or share intent fired | `kind` (`identity`, `money_type`, `monthly_read`), `channel` (`whatsapp`, `system`) |

### 4.3 B. Account

| Event | src | Trigger | Properties |
|---|---|---|---|
| `otp_requested` | c | Send code / Resend / WhatsApp tapped (SH `otp_sent`) | `attempt_n`, `channel` (`sms`, `whatsapp`), `context` (`login`, `phone_change`, `export`, `delete`) |
| `otp_autofilled` | c | Code filled by SMS Retriever / iOS one-time code | `method` (`sms_retriever`, `ios_one_time_code`) |
| `otp_verified` | c | Verification succeeded (SH) | `attempt_n`, `is_new_user` bool, `context` |
| `otp_failed` | c | Verification failed (SH) | `reason` (`wrong`, `expired`, `locked`, `rate_limited`), `attempt_n` |
| `consent_given` | s | A consent ledger row with `action = grant` is stored (SH; consents.md §6) | `consent_type` (`terms_privacy`, `account_updates`, `statement_processing`, `marketing`, `reminders`, `analytics`, `parser_improvement`), `notice_version` |
| `consent_withdrawn` | s | A consent is withdrawn | `consent_type` |
| `account_created` | s | New user record activated after required consents | `has_quiz` bool, `referral_code_used` bool, `platform` |
| `profile_completed` | c | Continue on P-Name (SH) | `email_given` bool, `referral_source` (`install_referrer`, `link`, `manual`, `none`) |
| `referral_code_applied` | s | Code accepted or rejected at sign-up | `valid` bool, `reason` (`ok`, `not_found`, `own_code`, `not_new`) |
| `logged_out` | c | Session ends on device | `reason` (`user`, `device_switch`, `expired`, `reuse_detected`, `deleted`) |
| `session_revoked` | s | Server revokes a session | `reason` (`new_device`, `reuse_detected`, `admin`, `deletion`) |

### 4.4 C. Tracker, spends, statements, bills

| Event | src | Trigger | Properties |
|---|---|---|---|
| `tracker_setup_started` | c | P-Setup shown in create mode | `salary_needed` bool |
| `tracker_setup_completed` | s | Setup saved (SH `tracker_setup_done`) | `salary_asked` bool, `salary_day_group` (`d1`, `d2_27`, `d28_31`), `balance_band` |
| `first_spend_guided` | c | Guided first spend saved (plan §4 stage 5) | `method` (`text`, `voice`, `manual`) |
| `entry_added` | c | Any entry saved, including offline (SH) | `type` (`spend`, `income`, `goal_deposit`, `investment`, `card_bill_payment`, `no_spend`), `category`, `source` (`manual`, `voice`, `text`, `statement`, `bill`), `amount_band`, `offline` bool, `backdated` bool |
| `entry_edited` | c | Entry changed | `fields` (list of the changed fields: `amount`, `note`, `category`, `source`, `date`), `category_changed` bool |
| `entry_deleted` | c | Entry deleted | `type`, `age_days` band |
| `voice_started` | c | Mic tapped | `permission` (`granted`, `prompted`, `denied`), `recognizer_available` bool |
| `text_parsed` | c | Once per visit, for the last parse shown, when P-VoiceText is left (save, Close or back) | `input` (`text`, `voice`), `items_parsed`, `items_unparsed` |
| `parse_saved` | c | "Save N spends" tapped | `items_n`, `items_category_changed`, `items_removed` |
| `balance_updated` | c | Balance saved | `was_outdated` bool, `source` (`manual`, `statement`) |
| `balance_outdated_shown` | c | Outdated state shown | `reason` (`salary_day`, `eight_days`) |
| `salary_credited` | s | Salary credit job ran for the user | `added` bool |
| `cycle_viewed` | c | A past cycle opened | — |
| `statement_suggestion_shown` | c | Home card I05 shown, once per visit (plan §4 stage 11) | — |
| `statement_suggestion_tapped` | c | Upload statement tapped on the Home card I05 | — |
| `statement_suggestion_dismissed` | c | Not now tapped on the Home card I05 | — |
| `statement_upload_started` | c | P-StmtUpload opened | `from` (`add_sheet`, `suggestion`, `setup`, `you`) |
| `statement_uploaded` | s | File received (SH) | `size_band`, `password_used` bool |
| `statement_parsed` | s | Parse succeeded (SH) | `bank` (`hdfc`, `sbi`, `icici`, `axis`, `kotak`, `generic`), `months`, `txn_band`, `salary_found` bool, `bills_found_n` |
| `statement_failed` | s | Parse failed (SH) | `error`: the parser's error code (`not_pdf`, `unreadable`, `password_required`, `password_incorrect`, `too_large`, `too_short`, `no_transactions`, `unsupported_layout`, `internal_error`; `@paisaroll/contracts/internal` `ParserErrorCode`), or `timeout` / `rate_limited` from the API |
| `statement_applied` | s | Review applied | `salary_used` bool, `bills_added_n`, `history_months`, `current_rows_n`, `duplicates_skipped_n`, `plan_updated` bool |
| `bill_added` | c | Bill saved | `category`, `source` (`manual`, `statement`, `emi_calc`, `quiz_prompt`) |
| `bill_marked_paid` | c | Mark paid | `on_time` bool, `created_type` (`spend`, `card_bill_payment`) |
| `bill_skipped` | c | Bill skipped this month | — |
| `bill_deleted` | c | Bill deleted | — |

### 4.5 D. Goals

| Event | src | Trigger | Properties |
|---|---|---|---|
| `goal_suggestion_shown` | c | Suggested first goal shown (plan §4 stage 4) | `goal_type` |
| `goal_created` | s | Goal saved (SH) | `goal_type` (`emergency_fund`, `phone`, `trip`, `bike`, `wedding`, `education`, `custom`), `target_band`, `months`, `suggested` bool |
| `goal_deposit_added` | s | Deposit stored | `goal_type`, `amount_band`, `is_first_deposit` bool |
| `goal_withdrawal_added` | s | Withdrawal stored | `goal_type`, `amount_band` |
| `goal_milestone_reached` | s | 25/50/75/100% crossed for the first time | `goal_type`, `milestone` |
| `goal_edited` | c | Goal edited | `target_lowered` bool, `date_changed` bool |
| `goal_deleted` | c | Goal deleted | `had_reward` bool |

### 4.6 E. Habits, rewards, check-in, referrals, notifications

| Event | src | Trigger | Properties |
|---|---|---|---|
| `streak_extended` | s | Day closed with activity | `streak_band` |
| `streak_frozen` | s | Freeze used for a missed day (plan D6) | `freezes_left` |
| `streak_reset` | s | Missed day without freeze | `streak_band` (length before reset) |
| `no_spend_marked` | c | "No spend today" tapped (conflict-log 33) | — |
| `freeze_offer_viewed` | c | Freeze sheet opened | `from` (`checkin`, `rewards`, `home_card`) |
| `freeze_purchased` | s | Freeze bought with coins | `held_after` (1–2) |
| `freeze_purchase_failed` | c | Purchase blocked | `reason` (`max_held`, `insufficient_coins`, `offline`) |
| `coins_earned` | s | Ledger earn (SH) | `reason`, `coins` |
| `coins_spent` | s | Ledger spend (SH `coins_redeemed`) | `reason` (`streak_freeze`, `theme`), `coins` |
| `coins_expired` | s | Expiry job (SH) | `coins` |
| `coins_reversed` | s | Reversal (goal anti-fraud, admin) | `reason`, `coins` |
| `theme_bought` | s | Theme bought with coins (SH) | `theme_code` |
| `theme_applied` | c | Theme set in use (SH) | `theme_code` |
| `badge_earned` | s | Badge awarded (SH) | `badge_code` |
| `checkin_available` | s | Weekly check-in generated | `is_first` bool |
| `checkin_opened` | c | Check-in opened | `source` (`push`, `home_card`) |
| `checkin_card_viewed` | c | Each card shown, once per visit | `card_index` (1–5), `card_code` (`your_week`, `spending`, `win`, `try_next`, `coming_up`) |
| `checkin_completed` | c | "Done" on the last card | `cards_seen` |
| `notification_permission_prompted` | c | OS prompt shown | `context` (`first_spend`, `day7`, `settings`) |
| `notification_permission_result` | c | OS prompt answered | `granted` bool |
| `notification_sent` | s | Dispatcher sent a push/SMS | `notification_id` (N01–N20), `class` (`t`, `n`), `variant`, `deferred` bool |
| `notification_opened` | c | App opened from a notification: once per tap, when its link opens (a tap that waited for sign-in counts then) | `notification_id` (N01–N20), `variant` |
| `reminder_changed` | c | A reminder setting changed | `reminder` (`daily`, `checkin`, `bills`, `salary_day`, `goals_levels`, `coins_invites`; the switches in notifications.md §1.3), `enabled` bool, `time_slot` (for daily) |
| `referral_prompt_shown` | c | Invite prompt after a peak moment (plan §4 stage 10) | `trigger` (`level_up`, `monthly_read`) |
| `referral_screen_viewed` | c | P-Referral shown | `from` (`you`, `rewards`, `level_up`, `monthly_read`; `link` when none is given, e.g. a link or Home's invite card) |
| `referral_link_shared` | c | Share intent fired | `channel` (`whatsapp`, `system`, `copy`) |
| `referral_install_attributed` | s | Install linked to a code (Play Install Referrer, or manual code) | `platform`, `method` (`install_referrer`, `manual`) |
| `referral_signed_up` | s | Friend's account created with code | — |
| `referral_qualified` | s | Friend met all conditions (plan §2.3) | `days_to_qualify` band |
| `referral_rewarded` | s | 100 coins credited | `monthly_count` (1–5) |
| `referral_rejected` | s | Not eligible or rejected in review | `reason` (`phone_not_new`, `device_not_new`, `attestation_failed`, `monthly_cap`, `review_rejected`) |

### 4.7 F. Insights and monthly read

| Event | src | Trigger | Properties |
|---|---|---|---|
| `insights_viewed` | c | Insights view shown | `has_plan` bool, `has_money_type` bool, `has_grade` bool |
| `bucket_opened` | c | P-Bucket opened (SH) | `bucket`, `period` (`week`, `month`, `year`) |
| `category_remapped` | c | Category moved to another bucket | `category`, `from_bucket`, `to_bucket` |
| `daymap_opened` | c | P-DayMap opened (SH) | — |
| `daymap_day_opened` | c | A day opened on P-DayMap (SH) | — |
| `insight_tile_tapped` | c | Insight tile tapped | `insight_code` |
| `goal_tip_tapped` | c | Goal tip tapped | — |
| `money_type_unlocked` | s | First money type available (plan §4 stage 8) | `type_code` |
| `money_type_viewed` | c | Money type card or sheet opened | `type_code`, `so_far` bool |
| `grade_viewed` | c | Report card opened | `grade` (`a`, `a_minus`, `b_plus`, `b`, `b_minus`, `c_plus`, `c`, `d`) |
| `monthly_read_generated` | s | Cycle close produced the read | `cards_n`, `has_grade` bool, `level_changed` bool |
| `monthly_read_opened` | c | Read opened (SH `wrap_opened`) | `source` (`push`, `home_card`, `insights`), `cycle_age_days` (whole days since salary day closed the cycle; 0 while it is open) |
| `monthly_read_card_viewed` | c | Each card shown, once per visit | `card_index` (1–5), `card_code` (`headline`, `numbers`, `report_card`, `money_type`, `next_month`) |
| `monthly_read_completed` | c | Last card reached | `cards_seen`, `theme_code` |

### 4.8 G–H. You, privacy, help, tools

| Event | src | Trigger | Properties |
|---|---|---|---|
| `haptics_toggled` | c | Haptics switch changed | `enabled` bool |
| `phone_change_completed` | s | Mobile number changed after OTP | — |
| `export_requested` | s | Export request created (SH 72 h) | — |
| `export_ready` | s | Export file ready | — |
| `export_downloaded` | c | Export file downloaded | — |
| `deletion_requested` | s | Deletion confirmed with OTP | `source` (`app`, `web`) |
| `deletion_completed` | s | Erasure finished (first-party aggregate only) | — |
| `help_opened` | c | P-Help shown | — |
| `support_contact_tapped` | c | WhatsApp or call tapped | `channel` (`whatsapp`, `call`), `within_hours` bool |
| `faq_opened` | c | FAQ article opened | `faq_id` |
| `emi_calculated` | c | Slider or amount input settles for 1 s (SH) | `loan_type` (`home`, `personal`, `card`), `amount_band`, `tenure_months`, `rate_band` |
| `emi_reminder_created` | c | "Add as an EMI reminder" saved | `loan_type` |

## 5. Funnels mapped to KPIs (plan §3 KPIs)

| KPI (target) | Definition | Events |
|---|---|---|
| Quiz start → reveal **≥ 80%** | Weekly ratio of anonymous counters: `reveal_viewed` ÷ `quiz_started` (first runs only; retakes by signed-in users are excluded). Step counters show where people drop. Counters can't follow one person, so this is an aggregate ratio, not a per-user funnel. | ⓐ `quiz_started` → `quiz_step_completed_1…5` → `quiz_completed` → `reveal_viewed` |
| Reveal → account **≥ 60%** | Weekly ratio: `account_created{has_quiz=true}` (first-party aggregate) ÷ `reveal_viewed` counter. Diagnostic step counters: `reveal_cta_tapped_save_plan`, then server counts of `otp_requested`, `otp_verified`, required consents stored. | ⓐ `reveal_viewed` → ⓐ `reveal_cta_tapped_save_plan` → `otp_verified` → `consent_given` (`terms_privacy`, `account_updates`) → `account_created` |
| Tracker setup **≥ 70%** | Share of `account_created` followed by `tracker_setup_completed` within 7 days | `account_created` → `tracker_setup_started` → `tracker_setup_completed` |
| Skip path (diagnostic) | Skippers who later finish the quiz | `quiz_skipped` → `account_created` → `tracker_setup_completed` → `quiz_completed{is_retake=false}` |
| First spend (diagnostic) | Setup → first entry same day | `tracker_setup_completed` → `first_spend_guided` / `entry_added` |
| D1 / D7 / D30 retention | User active (any `app_opened`) on day 1 / 7 / 30 after `account_created`, IST days | `account_created`, `app_opened` |
| Logging 3+ days a week **≥ 25%** | Of users with tracker set up and active that week, share with entries or no-spend markers created on ≥ 3 distinct IST days (Mon–Sun) | `entry_added` (by `client_ts` day) |
| Weekly check-in completion | `checkin_completed` ÷ `checkin_available` per week | `checkin_available` → `checkin_opened` → `checkin_completed` |
| Monthly read opens | `monthly_read_opened` within 7 days ÷ `monthly_read_generated` | `monthly_read_generated` → `monthly_read_opened` → `monthly_read_completed` → `share_card_created{monthly_read}` |
| Level-ups per month | Count of `level_changed{direction=up}` per calendar month ÷ monthly actives | `level_changed` |
| Referral conversion | Sharers → qualified friends | `referral_link_shared` → `referral_install_attributed` → `referral_signed_up` → `referral_qualified` → `referral_rewarded` |
| Crash-free sessions **≥ 99.5%** | Sentry release health | (Sentry) |
| **North star**: share of monthly actives who saved this month | Monthly actives (≥ 1 `app_opened` in the calendar month) with ≥ 1 `goal_deposit_added` (any goal, including the emergency fund) in that month. Computed server-side from `goal_deposits` so it covers every user. | `goal_deposit_added` |
| Statement adoption (diagnostic) | Suggestion → applied | `statement_suggestion_shown` → `statement_upload_started` → `statement_parsed` → `statement_applied` |
| Freeze uptake (diagnostic) | Day-7 users who buy a freeze within 14 days | `checkin_completed{is_first}` → `freeze_offer_viewed` → `freeze_purchased` |

## 6. First-party aggregates (no third party)

For users without analytics consent, and as the source of truth for business KPIs, WS6 maintains daily aggregate tables in Postgres computed from operational data: sign-ups, setups, active days, entries per IST day, deposits, check-ins, monthly reads opened, level changes, referrals. They hold counts by day and by band only, never per-person exports (**Proposed — needs legal sign-off**).

## 7. Acceptance criteria

1. Given any event in the PostHog live stream, then it appears in this catalogue with exactly the listed properties.
2. Given an entry of ₹1,250, then `entry_added.amount_band` is `1k_4k` and no property holds 1250.
3. Given a user who tapped "Not now" on the analytics card, then no client event is sent to PostHog, and their activity still appears in first-party aggregate counts.
4. Given a person doing the quiz before sign-up, then the only network calls carrying quiz activity are anonymous counters with a name and date, and no request carries a device, install or user identifier.
5. Given an offline entry synced later, then `entry_added` carries `offline: true` and the original `client_ts`.
6. Given an account deletion, then the user's PostHog person and events are deleted by the deletion job.
7. Given the north-star query for a month, then it counts each user once and includes emergency-fund deposits.
