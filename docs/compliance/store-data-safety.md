# DRAFT for the owner and counsel: store data-safety facts from the code

> **Nothing here is decided or submitted, and it is not legal advice.** It says what the code on `ws9/batch-9` at 80506646 does (2026-12-27), with the file that proves each answer. The owner and counsel decide what to declare.

The forms themselves are drafted in [Play data safety](../qa/store-listing/play-data-safety-draft.md) and [App Store privacy labels](../qa/store-listing/app-store-privacy-labels-draft.md). This page is the evidence behind them, and where the code and those drafts disagree. Paths under "Proof" start at `apps/mobile/src/` unless they start with another folder.

**Words used.** "Collected" means it leaves the phone. "Shared" means it goes to a company that isn't working for us. "Optional" means a member can use the app without giving it. How each store defines them is in [store-policies.md](store-policies.md) §7.

## 1. Where the code and the forms disagree

| # | What | Forms say | Code does | For |
|---|---|---|---|---|
| 1 | Push token | Collected | Not collected yet: nothing in the app asks for one (`core/push/push-token.ts` is a stub). An unmerged branch adds it (`ws3/push-token`) | Answer from the build that is submitted |
| 2 | Phone model | Collected | Our api gets the platform, OS and app version, not the model (`core/session/SessionProvider.tsx`). Only crash reports hold the model (`core/telemetry/scrub.ts`) | Owner |
| 3 | Bill and goal names | Used by us only | Reminders and goal messages put the name in the message text, which passes through Expo and Google or Apple (`apps/api/src/modules/notifications/catalogue.ts`, N07, N08, N15). It starts once there are push tokens | Counsel: does a service provider need naming here? |
| 4 | Insurance answers | Under "Other financial info" | Analytics can also get whether the member holds health, family health and term cover, with consent (`core/telemetry/events.ts`, `quiz_step_completed`) | Counsel: does cover held count as health data? |
| 5 | App Store privacy manifest | Must agree with the labels | **`app.json` has none** (`ios.privacyManifests`). Several libraries bring their own | Lane A, before the first upload |
| 6 | Crash reports before sign-in | Collected | Reporting starts when the app opens, before anyone agrees to anything (`app/_layout.tsx`). Off until a build sets its key | Counsel (release gate G-5) |
| 7 | Voice | Not collected | True today because there is no microphone at all: no speech library in `apps/mobile/package.json`, and no permission | Answer again when voice is built (Q15) |

## 2. The yes-or-no questions

| Question | What the code shows | Proof |
|---|---|---|
| Is everything encrypted on the way? | Yes. The app’s address is `https://`, the server refuses anything older than TLS 1.2 and turns `http` into `https`. Store builds allow no plain connection on iOS, and Android refuses it by default. Only test builds can turn it on | `core/api/client.ts`; `infra/terraform/modules/lb-armor/main.tf`; `apps/mobile/plugins/with-store-ats.js`; `apps/mobile/plugins/with-e2e-cleartext.js`; checked on built apps by `e2e/sweeps/android-manifest.mjs` and `e2e/sweeps/ios-info-plist.mjs` |
| Can a member ask for deletion in the app? | Yes. Erased after 30 days, and cancellable until then | `apps/api/src/modules/privacy/deletion-service.ts`, `apps/api/src/modules/privacy/erasure.ts`; `apps/api/test/integration/privacy-deletion.test.ts` |
| Can they ask on the web? | The api part is built. **The page at `paisaroll.com/delete-account` isn’t in this repo**, and Google asks for its address | `apps/api/src/modules/privacy/routes.ts`; [website-setup.md](../infra/website-setup.md) §5 |
| Can they get a copy of their data? | Yes, in the app, for 7 days | `apps/api/src/modules/privacy/export-service.ts`; `apps/api/test/integration/privacy-export.test.ts` |
| Does the app show adverts or read an advertising ID? | No. The advertising permission is blocked, and no advertising library is installed | `apps/mobile/app.json` (`blockedPermissions`); `apps/mobile/package.json` |
| Is a member followed across other companies’ apps? | No code does this | As above; `core/telemetry/analytics.ts` |
| Is anything sold or given to a company for its own use? | No code does this. Whether each company below is a "service provider" depends on its contract | §4; contracts: [dpdp.md](dpdp.md) §7 |

## 3. What is collected

| What | Collected | Optional | Used for | Proof |
|---|---|---|---|---|
| Mobile number | Yes | No | Sign-in, security, the deletion message; product news only if they tick it | `core/auth/AuthFlow.tsx`; `apps/api/src/modules/auth/otp-sender.ts` |
| Name | Yes | No | Greeting and account | `core/auth/AuthFlow.tsx` |
| Email | Yes | Yes | Account; product news only if they tick it | `core/auth/AuthFlow.tsx`; `core/auth/consents.ts` |
| User ID we make | Yes | No | Linking the member’s own records | `packages/db/src/schema/platform.ts` (`users.id`) |
| Install ID the app makes | Yes | No | One active phone, abuse limits. Never a hardware ID | `core/api/device.ts` |
| Push token | Not yet (§1 row 1) | Yes: the phone asks | Reminders and account messages | `core/push/push-token.ts` |
| Age and city | Yes, after sign-up | Yes: "Prefer not to say" and "Not sure" | Typical costs in the plan; under-18s are blocked | `features/quiz/model`; `packages/contracts/src/routes/assessment.ts` |
| Salary, spending, savings, loans and cover held | Yes, after sign-up | No for the plan; most answers allow "Not sure" | The plan and money level | The same files |
| Spends, income, balance, goals and bills | Yes | No for tracking; goals and bills are | Tracking, insights and reminders | `core/outbox`; `features/goals/data/goals.ts`; `features/bills/data/bills.ts` |
| Notes, goal names and bill names | Yes | Yes | The member’s own records | `packages/db/src/schema/tracking.ts` |
| Bank statement and its password | Yes, **held only while it is read** | Yes, with consent each time | Finding salary, bills and spending. Only what the member applies is saved | `features/statements/data/upload.ts`; `apps/api/src/modules/statements/parser.ts` |
| Words they correct after typing a spend | Yes, with no user ID | Yes, off until they agree | Better reading of typed spends | `features/voice/useParserImprovement.ts`; `apps/api/src/modules/parser/routes.ts` |
| Coins, streaks, badges and invites | Yes (made by our server) | No | Rewards; stopping fake invites | `packages/db/src/schema/engagement.ts` |
| Invite code from the Play Store | Yes, Android only | Yes | Pre-filling the invite box | `core/auth/referral.ts` |
| How they use the app | Yes, by event, with bands and never exact amounts | Yes, off until they agree | Improving the app | `core/telemetry/analytics.ts`; `core/telemetry/events.ts`; `core/telemetry/analytics.test.ts` |
| Step counts before sign-up | Yes: the step and the date, with no ID | **No** | How many people finish the quiz | `features/quiz/model/funnel.ts`; `packages/db/src/schema/engagement.ts` (`funnel_counters`) |
| Crash reports, with phone model, OS and app version | Yes, once a build sets the key | **No switch** | Fixing faults | `core/telemetry/sentry.ts`; `core/telemetry/scrub.ts`; `core/telemetry/scrub.test.ts` |
| Network address | Yes | No | Abuse limits, proof of consent, security logs. Never turned into a place | `apps/api/src/core/http.ts`; `packages/db/src/schema/platform.ts` (`consents.ip`, `otp_requests.ip`) |
| Purchases | No. Plus is off, and the app has no purchase library | | | `apps/mobile/package.json` |

**Not collected, and what would fail if that changed:** location, contacts, SMS, photos, camera, calendar, call logs and installed apps. `e2e/sweeps/android-manifest.mjs` fails an Android build with any permission outside the allowed list, and `e2e/sweeps/ios-info-plist.mjs` an iOS build that asks for one. They run on the nightly builds.

## 4. Who gets it

| Company | Gets | Proof |
|---|---|---|
| Google Cloud, in Mumbai, with backups in Delhi | Everything stored | `infra/terraform/envs/prod/main.tf` |
| MSG91 | The number and the code, or the deletion date | `apps/api/src/modules/auth/otp-sender.ts`; `apps/api/src/core/sms.ts` |
| Meta (WhatsApp) | The number and the code, when the member picks WhatsApp | `apps/api/src/modules/auth/otp-sender.ts` |
| Expo, then Google or Apple | Push token and message text, once tokens are sent | `apps/api/src/modules/notifications/push.ts` |
| Sentry | Crash reports, and the user ID after sign-in | `core/telemetry/sentry.ts` |
| PostHog, in the EU | Events and the user ID, with consent | `core/telemetry/analytics.ts` |

## 5. Questions for the owner and counsel

Recommendation first. None of these is answered here.

1. **Answer the forms from the exact build that is submitted, not from this page.** Rows 1, 5 and 7 of §1 change with the next merges. Agreed?
2. **Declare the step counts before sign-up as required.** They can’t be turned off (Q24, A2).
3. **Ask counsel whether "cover held" is health data**, or stop sending those three answers to analytics.
4. **Ask counsel whether a network address must be declared** when it is never turned into a place (Q24, A3).
5. **Confirm the crash report basis before sign-up** (release gate G-5).
6. **Who publishes the web deletion page, and by when?** Google’s form needs its address.
