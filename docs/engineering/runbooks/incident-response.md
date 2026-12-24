# Runbook: incident response

> Owner: orchestrator → WS4 (on-call tooling). Applies to every environment, but the legal clocks apply to prod and to any real personal data.
> Sources: plan §8 (CERT-In 6 hours; DPDP breach notice); `docs/compliance/dpdp.md` §4 (roles) and §10 (breach steps); DPDP Rules 2025, Rule 7 (transcription at [dpdpa.com](https://dpdpa.com/dpdparules/rule7.html), to be checked against the Gazette by counsel); CERT-In Directions of 28 April 2022 under section 70B(6) of the IT Act. This is an engineering runbook, not legal advice; counsel confirms the reporting channels and incident types before beta (`dpdp.md` §12, L12). Items marked **Proposed** need owner sign-off.

---

## 1. When to use this

Start this runbook for any of:

- A suspected or confirmed **personal data breach**. Under DPDP that includes unauthorised access or disclosure, and also accidental loss, destruction or alteration of personal data, or loss of access to it (Act s.2(u)). A bad restore or a deletion bug can count.
- A **cyber security incident** of a type listed by CERT-In (for example compromise of systems or accounts, unauthorised access, malicious code, attacks on servers or applications, data leaks).
- A **P1 alert** ([observability §7](../observability.md#7-alerts-and-routing)): fast SLO burn, uptime failure, OTP delivery collapse.

If in doubt, start it. Closing an incident that turned out to be nothing costs little; starting late can miss the 6-hour CERT-In window.

## 2. Roles

A small team will hold several roles at once; write down who holds which.

| Role | Does |
|---|---|
| **Incident lead** | Runs the incident, decides, starts the clocks, keeps the record. Engineering on call (`dpdp.md` §4) |
| **DPDP contact person** | Board intimation and user notices, with counsel (`dpdp.md` §4, §10) |
| **Counsel** | Confirms reportability and wording |
| **Comms** | Support macros (WhatsApp, phone, D12), store listing notes, in-app message |
| **Scribe** | Timeline with UTC and IST times |
| **CERT-In point of contact** | Interface with CERT-In (the Directions ask entities to designate one; counsel confirms) |

The owner names a person and a backup for each role before closed beta. **Proposed:** that contact list (names, phone numbers, backups) lives in a restricted document owned by the owner, not in this repo.

## 3. Severity

| Severity | Meaning | Examples |
|---|---|---|
| SEV1 | Personal data exposed or at risk, or the service is down for most users | Leaked database credentials; another user's data visible; admin account compromised; api down |
| SEV2 | Partial outage or a security weakness without known exposure | Sign-in failing for one channel; scheduled job failed for a day; WAF blocking real users |
| SEV3 | Minor, no user impact | A single failed deploy rolled back; a dependency vulnerability with no exploit path |

## 4. The first hour

| # | Step | Detail |
|---|---|---|
| 1 | **Declare** | Incident lead says "incident open", picks a severity, notes **time zero** (when we became aware) in UTC and IST |
| 2 | **Open the record** | Restricted incident document: time zero, who noticed, systems, suspected data types, estimated users, decisions with times (`dpdp.md` §10 step 1). No personal data in GitHub issues or chat |
| 3 | **Preserve evidence** | Don't delete logs, revisions, instances or backups. Logs are kept 400 days in the India bucket ([observability §2.6](../observability.md#26-where-logs-live-and-for-how-long)). Export relevant log ranges and audit entries to the incident record |
| 4 | **Contain** | See §6. Prefer reversible actions (revoke, rotate, roll back, flag off) |
| 5 | **Triage** (within 1 hour, `dpdp.md` §10 step 2) | Is personal data affected? Which data, how many users, since when? Is it a CERT-In reportable type? Counsel on the line for SEV1 |
| 6 | **Start the clocks** | §5. Put the deadlines in the record |

## 5. Legal clocks

Two separate clocks run (plan §8; `dpdp.md` §10):

| Clock | Deadline | What | Who |
|---|---|---|---|
| CERT-In | **Within 6 hours** of noticing or being told | Incident report through CERT-In's published channel (`dpdp.md` §10 notes the email as unverified; counsel confirms) | Incident lead / CERT-In point of contact |
| DPDP: users | **Without delay** | Notice to each affected user (§7.2) | DPDP contact person; WS6 sends |
| DPDP: Board, first notice | **Without delay** | Description of the breach: nature, extent, timing, location, likely impact (Rule 7(2)(a)) | DPDP contact person + counsel |
| DPDP: Board, detailed report | **Within 72 hours** of becoming aware, or longer if the Board allows | Updated details; facts and reasons; mitigation; findings about who caused it; remedial measures; report on user notices (Rule 7(2)(b)) | DPDP contact person + counsel |

Core DPDP obligations apply from 13 May 2027; we follow them now (plan §8; `dpdp.md` §2). CERT-In's directions are already in force.

## 6. Containment playbooks

All changes go through Terraform and CI except in a true emergency. **Proposed rule:** an emergency console or `gcloud` change by the owner is allowed during a SEV1, written into the incident record, and back-ported to Terraform the same day; the weekly drift check will flag it otherwise (`security.yml`).

| Situation | First actions |
|---|---|
| Leaked runtime secret | Follow [secret-leak](../../infra/runbooks/secret-leak.md). In short: Add a new secret version (`gcloud secrets versions add <name> --data-file=- --project=<project>`), deploy a new revision so services pick it up, disable the old version, rotate at the provider. For `phone-hmac-key` or `phone-encryption-key`, see [security §3](../security.md#3-secrets) (re-key job) |
| Leaked or forged access tokens | Rotate `jwt-signing-key` and revoke all sessions (users sign in again with OTP) ([auth-sessions §4.1](../auth-sessions.md#41-access-token)) |
| One user's account taken over | Revoke their sessions in admin (`/admin/users/:id/sessions/revoke`); lock OTP if needed; talk to the user through support |
| Staff account compromised | Switch them off in A-11 (their next request is refused) and remove them from the `ADMIN_ALLOWED_MEMBERS` secret, then run `infra` with action `apply`, so IAP stops them too ([security §8](../security.md#8-api-and-admin-security), A1); review `audit_log` for their actions |
| API bug exposing data | Turn the feature off with its flag (`app_config`) or roll back ([deploy-and-rollback](deploy-and-rollback.md)) |
| Abusive traffic, SMS pumping | Tighten Cloud Armor or API limits; require attestation for OTP sends once `/auth/otp/send` carries it (blocked on contracts pass 2; [otp-provider-outage §5](otp-provider-outage.md#5-sms-pumping-or-abuse)) |
| Database corrupted or data deleted | [database-restore](database-restore.md) |
| CI or Terraform identity misused | Disable the CI service account's WIF binding or the account itself in `paisaroll-ops`; review audit logs in all three projects |
| Compromised dependency or image | Stop deploys; pin back; rebuild; scan (OSV-Scanner, Trivy) |

## 7. Communication templates

Plain language, no blame, no false reassurance, no amounts in push text (`docs/product/notifications.md` G1–G2). Counsel reviews every external message before it goes out.

### 7.1 Internal status update (every 30–60 minutes during SEV1)

```
[SEV<n>] <short title> — update <hh:mm IST>
Status: investigating | contained | resolved
What we know: …
User impact: … (numbers, not names)
What we're doing: …
Next update: <hh:mm IST>
Clocks: CERT-In due <hh:mm IST>; Board 72 h due <date hh:mm IST>
```

### 7.2 Notice to affected users

Channels: in-app message and push to the active device; SMS only with a DLT-registered template (**Proposed:** register a breach-notice template before launch, since DLT approval takes time). Rule 7(1) asks the notice to cover the five points below.

```
Subject: Something went wrong with your PaisaRoll data

On <date>, <what happened, in one or two plain sentences: nature, extent, timing, where>.

What this could mean for you: <likely consequences relevant to this user>.

What we've done: <mitigation already in place, e.g. "we closed the gap within 2 hours and signed everyone out">.

What you can do: <specific safety steps, e.g. "sign in again with a new code; never share your code with anyone">.

Questions: <name/role>, <WhatsApp number>, <phone, 9am–9pm>, <email>.
```

### 7.3 First notice to the Data Protection Board

```
Data Fiduciary: <legal entity>, PaisaRoll app
Contact: <DPDP contact person, email, phone>
Became aware: <date, time IST>
Description: <nature, extent, timing, location of the breach>
Likely impact on Data Principals: <…>
Estimated number of Data Principals: <…>
Immediate measures: <…>
A detailed report will follow within 72 hours.
```

### 7.4 Detailed report to the Board (within 72 hours)

Headings from Rule 7(2)(b): updated and detailed description; broad facts on the events, circumstances and reasons that led to the breach; measures taken or proposed to mitigate risk; findings about the person who caused it; remedial measures to prevent recurrence; report on the notices given to affected users.

### 7.5 CERT-In report

Use CERT-In's incident reporting format and channel as confirmed by counsel. Keep ready: time of occurrence and of detection, affected systems (Cloud Run services, Cloud SQL, accounts), type of incident, indicators (IPs, request IDs), actions taken, contact details. Logs needed for the report are in the India bucket for 400 days.

### 7.6 Support macro (WhatsApp and phone, D12)

```
Thanks for reaching out. We're aware of <short plain description> and are working on it.
<What the user should do now, if anything.> We'll update you here by <time>.
```

## 8. After the incident

Within 5 working days (**Proposed**):

1. **Post-incident review**, blameless: timeline, impact (users, data, duration), root cause, what helped, what hurt, actions with owners and dates.
2. **Tests first:** every root cause gets a failing test before the fix where it can (CLAUDE.md §7).
3. **Update docs:** this runbook, the affected spec, and `dpdp.md` if obligations were unclear.
4. **Records:** keep the incident record, notices sent and Board correspondence with the DPDP records.
5. **Close** only when all actions have owners and the legal reports are filed.

## 9. Drills

Run one tabletop drill before closed beta (`dpdp.md` §10): a simulated leaked secret with personal data exposure, walking through the clocks, containment and every template. Record gaps as actions.

## 10. Open points

| Point | Owner |
|---|---|
| CERT-In reporting channel, incident types and point of contact (`dpdp.md` L12) | Counsel |
| CERT-In clock synchronisation direction for managed cloud services | Counsel, WS4 |
| Phone-capable alerting and named on-call people ([observability §7](../observability.md#7-alerts-and-routing)) | Owner |
| DLT template for breach notices (§7.2) | Teammate (accounts, D14) |
