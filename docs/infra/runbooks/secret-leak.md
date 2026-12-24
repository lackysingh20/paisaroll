# Runbook: a secret leaked

For a secret that someone outside may have seen: in a log, a screenshot, a commit, a laptop, a provider's breach. [secret-rotation.md](secret-rotation.md) has the commands; this page says what a leak lets someone do, what breaks while you rotate, and how to tell it worked.

## 1. First ten minutes

1. Open an incident ([incident-response](../../engineering/runbooks/incident-response.md)). The CERT-In and DPDP clocks run from when you noticed.
2. Write down which secret, which environment, and since when it was exposed. Never paste the value anywhere, the incident record included.
3. Rotate it (§2). Don't wait to learn whether it was used.
4. In prod, promote straight after the canary checks: until the new revision serves all traffic, the old one still trusts the leaked value.
5. Disable the old version, and only then look for misuse (§2, last column).
6. If it was in git, removing the commit doesn't help: the repo is public. Rotation is the fix.

## 2. Each secret

"Rotate" points to a section of [secret-rotation.md](secret-rotation.md).

| Secret | What a leak allows | Rotate | What breaks meanwhile | It worked when | Look for misuse in |
|---|---|---|---|---|---|
| `jwt-signing-key` | Forged access tokens, but only for someone who also knows a live session's ID, its user and its install ID: the api checks all three on every request | §2, "leaked": **leave `jwt_previous_version` null** | Every access token stops at once. The app refreshes and carries on; nobody signs in again. Refresh tokens don't depend on this key | An old token gets 401 `unauthorized`. A short rise in `/auth/refresh`, then normal | api logs: requests with odd addresses for one user |
| `otp-hmac-key` | Working out a code from its stored hash, for someone who also reads the database | §2 | Codes sent in the last 5 minutes are refused (`otp_invalid`); members ask for a new one | A new code signs in; `otp_invalid` falls back within 5 minutes | `signed_in` lines for members who say they didn't |
| `phone-encryption-key` | Reading members' numbers, for someone who also has the database or a backup | §6, all steps | Nothing, if the steps are done in order. Skipping the re-key job breaks the profile of every older member (500) | The second re-key run reports `rekeyed: 0`, and `/me` answers with one key mapped | Database and backup access in the audit logs. Backups from before the re-key still open with the old key for 30 days |
| `phone-hmac-key` | Testing whether a number is a member, for someone who also has the database | **Can't be rotated today** (ADR 0201): nobody's number would be found. Limit database access instead, and ask the owner | — | — | As above |
| `msg91-auth-key` | Sending SMS on our account and at our cost | §4: make the new key at MSG91, add it, roll the api, then disable the old key at MSG91 | Nothing in that order. If the old key is disabled first, codes stop until the roll ends ([otp-provider-outage](../../engineering/runbooks/otp-provider-outage.md)). If it's being abused now, disable it first and accept that | A code arrives on a real phone; no `401` or `403` from MSG91 in the logs; the old key fails at MSG91 | MSG91's delivery reports and balance: sends that our `otp/send` count doesn't explain |
| `revenuecat-webhook-secret` | Posting made-up subscription events. While Plus is off they are recorded and never acted on | §4: add the new value, roll the api, then change the header in RevenueCat's dashboard | Events between the two changes get 401. RevenueCat [retries 5 times over about 80 minutes](https://www.revenuecat.com/docs/integrations/webhooks), then gives up: do both within the hour | RevenueCat's test event gets 200; a call with the old value gets 401 | `webhook_events` rows with event IDs RevenueCat's dashboard doesn't show |
| `db-password` | Reading and changing the app's data, for someone already inside our network: the database has no public address | §3, then roll api and admin-api at once | Open connections carry on. New ones fail (500, `err_code` `28P01`) until the new revision serves; jobs that start before the apply finishes fail too | No `28P01` for 15 minutes; `/health` and a sign-in work | Cloud SQL connection logs: addresses other than the services' |
| `db-privacy-password` | As above, and deleting consents and audit rows | §3, with `privacy_password_version`; no roll | One hourly `privacy-requests` run may fail; the next one catches up | The next run succeeds | The same, for user `paisaroll_privacy` |
| `whatsapp-token` | Sending WhatsApp messages as us | §4 | WhatsApp codes stop if the old token goes first; SMS still works | A WhatsApp code arrives | Meta's message log |
| `expo-access-token` | Sending pushes to members whose push token is also known | §4; jobs need no roll | Nothing in order | The next `notifications-dispatch` run succeeds | Expo's dashboard |
| `sentry-dsn` | Sending false errors. The app carries its own DSN publicly, so this is the least urgent | §4 | Nothing | Errors arrive under the new key | — |
| `posthog-personal-api-key` | Reading and deleting analytics | §4; the job needs no roll | Erasures wait for the next hourly run | The next `privacy-requests` run succeeds | PostHog's activity log |

**Signing everyone out.** A leaked `jwt-signing-key` doesn't need it: the drill shows forged tokens stop with the rotation. If refresh tokens or the `sessions` table may have leaked too, sessions must be revoked, and today that is one user at a time in admin (open question: a way to do it for everyone).

## 3. The drill

`apps/api/scripts/secret-rotation-drill.mjs` rotates every secret above that needs no provider, and does a dry run for MSG91 and RevenueCat: a small server on the same machine answers as MSG91, and the script posts RevenueCat's events itself. No call leaves the machine. It runs the built api, the same bundles the image runs, on a throwaway Postgres with made-up keys, and restarts the api the way a new revision would. It takes about 20 seconds and needs Docker:

```bash
pnpm --filter @paisaroll/api build && node apps/api/scripts/secret-rotation-drill.mjs
```

It exits 1 if any check fails. Run it before a real rotation, and after a change to keys, sessions or `rekey-phones`.

| Secret | Proven on 2026-12-25 (45 checks passed) |
|---|---|
| `jwt-signing-key`, planned | Both keys accepted during the overlap; the old token refused after it |
| `jwt-signing-key`, leaked | A token forged with the leaked key works before and is refused after; the app refreshes without a new sign-in |
| `otp-hmac-key` | A code from before is refused; a new one signs in |
| `phone-encryption-key` | Every step of §6; the profile opens at each one, and fails if the re-key job is skipped |
| `revenuecat-webhook-secret`, dry run | A made-up event sent with a leaked value is recorded and never acted on. After the rotation the old value is refused; an event refused in between leaves no row, is accepted when sent again, and is recorded once. With no secret set, everything is refused |
| `msg91-auth-key`, dry run | With both keys on, codes go out before and after the roll, and still do once the old key is off. With the key in use switched off: 503 `otp_send_failed`, signed-in members carry on, and the log holds neither the key nor the number |
| `db-password` | Open connections carry on; a new one with the old password fails with `28P01`; a new revision works |

Not proven: how MSG91 and RevenueCat themselves behave (the stand-in refuses a key with an error inside a 200, which is our assumption). Not drilled: the other provider keys, and [everything only Google Cloud can do](secret-rotation.md#7-what-only-google-cloud-can-do). Do one planned `jwt-signing-key` rotation in staging before launch.
