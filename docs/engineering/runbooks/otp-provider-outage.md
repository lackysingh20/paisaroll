# Runbook: OTP provider outage

> Owner: WS2 (OTP service and switches), orchestrator (decisions). Sign-in is the front door: treat a full outage as SEV1 ([incident-response](incident-response.md)).
> Sources: plan §6 (Auth row: MSG91 SMS OTP + WhatsApp authentication template), §8 (DLT); SH §4.2; research §4 (MSG91, WhatsApp, DLT rules); [auth-sessions §2](../auth-sessions.md#2-phone-otp); WS4 `modules/lb-armor`. Items marked **Proposed** need sign-off. Checked against the code on 2026-12-25.
>
> **No sign-in switch is built.** Nothing in admin config changes how codes are sent. Items marked **Not built** are listed in [§8](#8-not-built); don't look for them during an incident. What you can do today is in [§4](#4-act).

---

## 1. What depends on what

| Channel | Provider | Used for |
|---|---|---|
| SMS | MSG91, with a DLT-registered entity, header and template | First choice for every OTP (SH §4.2) |
| WhatsApp | WhatsApp Business Platform authentication template | The api accepts it from the 3rd send in 10 minutes ([auth-sessions §2.4](../auth-sessions.md#24-resend-and-the-whatsapp-fallback)). It can't be made the first choice (**Not built**), and today it doesn't help when SMS is refused ([§4](#4-act)) |

**Who is affected.** Only people signing in: new users, someone on a new phone, or someone whose session expired. Signed-in users keep working, because refresh tokens last 30 days and are rotated on use ([auth-sessions §4.2](../auth-sessions.md#42-refresh-token)). Fresh-OTP actions (phone change, export, delete) also wait.

## 2. Detect

**Alert:** `One-time codes failing to send`

It fires on the first row below, from the api's `otp_sent` and `otp_send_failed` log codes. With few sign-ins, one failed send can be enough to fire it, so check how many there were:

```bash
gcloud logging read 'resource.type=cloud_run_revision AND jsonPayload.code=("otp_sent" OR "otp_send_failed")' \
  --project=$P --freshness=15m --format='value(timestamp,jsonPayload.code,jsonPayload.channel)'
```

**Alert wanted:** slow delivery and falling conversion (the next two rows). Neither can be built yet: the api receives no delivery reports, and it doesn't count verified codes as a metric. Until then, support's messages are the only sign that codes are accepted but don't arrive.

| Signal | Threshold (**Proposed**) | Source |
|---|---|---|
| Send errors from the provider | Above 20% of sends for 5 minutes | The alert above, from the log metric `otp_sends` |
| Delivery time | Fewer than 95% delivered within 30 s in an hour | Delivery reports in the MSG91 dashboard; the api receives none (**Not built**) |
| Conversion | Verified sign-ins per send more than 50% below the same hour last week | **Not built** as a metric. By hand: count `signed_in` against `otp_sent` in the logs |
| Support | Several "didn't get the code" messages in an hour | WhatsApp and phone support (D12) |

## 3. Diagnose

| Question | How |
|---|---|
| Is it all SMS or some operators? | Delivery reports by operator in the MSG91 dashboard |
| Is MSG91 itself down? | MSG91 status and account dashboard; `otp_send_failed` in our logs with `channel` `sms`. The entry doesn't carry MSG91's status code, so the cause has to come from the dashboard |
| Is our template or header blocked? | DLT portal: template deactivated (unused for 90 days) or suspended: under the TCCCPR (Third Amendment) Regulations, 2026, notified 2026-09-18, the originating telco must suspend a misused header or template across all operators within 6 hours of noticing the misuse ([TRAI regulation](https://www.trai.gov.in/sites/default/files/2026-09/Regulation_18092026.pdf); confirm against the gazette text) (research §4) |
| Out of credit? | MSG91 balance |
| Key revoked or IP not allowed? | MSG91's dashboard (our logs don't show a `401` or `403`); `msg91-auth-key` version; Cloud NAT IP allow-list ([security §5](../security.md#5-network-and-edge)) |
| Is it us? | Recent deploy? Roll back first ([deploy-and-rollback](deploy-and-rollback.md)) |

## 4. Act

| Situation | What you can do today |
|---|---|
| A deploy caused it | Roll back ([deploy-and-rollback](deploy-and-rollback.md)) |
| Out of credit | Top up MSG91. Nothing to deploy |
| Key problem | Rotate the key: `printf %s "$KEY" \| gcloud secrets versions add msg91-auth-key --data-file=- --project=paisaroll-prod`, then deploy a new revision |
| Template or header blocked | Fix in the DLT portal with the teammate who owns accounts (D14) |
| SMS slow but arriving | Nothing to switch. Support tells people to wait for the code; it lasts 5 minutes |
| SMS failing, WhatsApp fine | No switch. Making WhatsApp the first choice needs a code change and a deploy |
| Both channels down | No sign-in banner exists. Tell support, and wait for or escalate to the provider. Signed-in users are unaffected |

**The WhatsApp fallback doesn't cover a refused SMS.** Found by reading the code on 2026-12-25; not tried on a phone:

- When the api answers `503 otp_send_failed`, the app stays on the phone-number screen. Only the code screen has the WhatsApp button (`apps/mobile/src/app/(auth)/phone.tsx`, `otp.tsx`).
- When SMS is accepted but doesn't arrive, the app offers WhatsApp after 3 sends (`AuthFlow.tsx`), but the api allows only 3 sends in 10 minutes. The WhatsApp send is the 4th, so it gets `429` until the oldest send is 10 minutes old.

So during an outage, don't tell people to use WhatsApp to get their code. The fix is an open question for the owner, because it changes an existing app test.

**Rate limits during an outage.** Failed sends count against the per-number limits, 3 in 10 minutes and 5 a day ([auth-sessions §2.2](../auth-sessions.md#22-send)), so people can use up their sends by retrying. There is no exception for an outage (**Not built**), and unlocking OTP in admin clears a wrong-code lock; it isn't a way to raise the send limits. Never relax the 3-wrong-codes lock: it protects accounts, not delivery.

## 5. SMS pumping or abuse

**Alert:** `One-time codes surging`

**Proposed, and switched off.** It fires when the api sends more codes in an hour than `otp_sends_per_hour` (`infra/terraform/envs/<env>/main.tf`), which is empty until the owner sets it from two weeks of beta traffic. When it fires:

1. Count the last hour's sends by channel, with the command in §2 and `--freshness=1h`.
2. **Compare with sign-ins.** Codes far above `signed_in` log entries mean nobody is typing them in, which is pumping. A launch, a campaign or a database restore raises both together: that isn't abuse. Check the SMS balance and close the alert.
3. If it is abuse, go through the table below.

Signs: sends far above normal, many numbers from few IPs or devices, low verify rate, delivery to unusual number ranges.

| Step | Action |
|---|---|
| 1 | Tighten Cloud Armor's OTP-path limit (`sensitive_rate_limit`, today 30 per 60 s per IP, **Proposed**) through a Terraform PR; in a SEV1 the owner may change it in the console and back-port the same day ([incident-response §6](incident-response.md#6-containment-playbooks)) |
| 2 | Tighten the per-device (10 a day) and per-IP (60 an hour) send limits. They are constants in `apps/api/src/core/policy.ts` (`AUTH_LIMITS`), not config, so this needs a code change and a deploy |
| 3 | Requiring a passing attestation for every send is **Not built**: `/auth/otp/send` has no attestation field ([auth-sessions §3](../auth-sessions.md#3-device-attestation)) |
| 4 | Ask MSG91 for a spend cap or alert if the account supports one (**Proposed**) |
| 5 | Record costs and patterns in the incident record |

## 6. Recover

1. Undo any limit you tightened, one at a time, and watch `otp_sent` against `signed_in` for 30 minutes (command in [§2](#2-detect)).
2. Confirm locked numbers have expired (15 minutes) or unlock in admin for users who contacted support (audited).
3. Post-incident review ([incident-response §8](incident-response.md#8-after-the-incident)). If the outage lasted more than an hour, consider making WhatsApp a permanent equal option (product decision).

## 7. Prepare before launch

| Item | Owner |
|---|---|
| Both channels working in staging with real test numbers | WS2 |
| WhatsApp fallback fixed for a refused or undelivered SMS ([§4](#4-act)) | Owner to decide; then mobile and WS2 |
| Decide which switches in [§8](#8-not-built) to build | Owner |
| DLT template use at least every 90 days for every registered template, including the breach-notice one | Teammate (D14) |
| MSG91 balance alert and contact for escalation | Teammate (D14) |
| WhatsApp billing in INR by 31 Dec 2026 (research §4) | Teammate (D14) |

## 8. Not built

These were proposed in earlier versions of this runbook. None exists in the code, the contracts or admin config. [otp-outage.md](../otp-outage.md) (PROPOSED) recommends building two switches in their place: `otp.first_channel`, to send codes by WhatsApp first, and `otp.hold`, to stop new codes for a while.

| Name | What it was meant to do |
|---|---|
| `otp.primary_channel` | Make WhatsApp the first channel |
| `otp.whatsapp_after_resend` | Offer WhatsApp from the 1st resend |
| `otp.require_attestation` | Refuse sends from a device that fails attestation |
| `auth.banner` | Show a message on the sign-in screen |
| An outage flag (never named) | Stop sends the provider refused from counting towards the limits |
| `otp_send_total`, `otp_verify_total`, `external_call_seconds` | Metrics; still **Proposed** in [observability §3.3](../observability.md#33-application-metrics-proposed) |
