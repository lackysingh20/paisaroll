# Switches for a sign-in code outage

> **PROPOSED. Nothing here is built.** It answers the open question on the [OTP outage runbook](runbooks/otp-provider-outage.md), which names four switches that don't exist: `otp.primary_channel`, `otp.whatsapp_after_resend`, `otp.require_attestation` and `auth.banner`. Checked against `ws9/batch-9` on 2026-12-25.

## 1. Recommendation

Build **two** switches before launch, and take the other two out of the runbook.

| # | Switch | Values | What it is for | Cost (**estimate**) |
|---|---|---|---|---|
| 1 | `otp.first_channel` | `sms` (default), `whatsapp` | SMS is down and WhatsApp works | Small: api and contract. One line of words in the app |
| 2 | `otp.hold` | `false` (default), `true` | Both are down, or codes are being abused | Small: api and contract. One line of words in the app |

Both are live config keys. An admin changes them in the console (A-08), it is audited, and the api obeys the next request: it reads the live config from the database each time and doesn't cache it.

The api enforces both, so they work for **every installed app version**. That is the main reason to prefer them to a banner that only a new app version can show.

## 2. What happens today without them

| Outage | Today |
|---|---|
| SMS fails with an error | The api answers `503 otp_send_failed`: "We couldn't send the code. Please try again." Each failed send still counts |
| SMS accepted but never arrives | Nobody is told. WhatsApp is offered only after three sends, 30 seconds apart, so a member who waits can get a code after about a minute |
| SMS errors, WhatsApp works | **WhatsApp can't be reached in the app.** It counts only sends that succeeded, so the button never appears. The api, which counts every send, would allow it from the third |
| Both fail | Three tries, then "You've asked for a few codes already" for up to 10 minutes; five tries end the day |
| Already signed in | Nothing changes: refresh sends no code |

The third row is the gap that matters most, and switch 1 closes it.

## 3. Switch 1: `otp.first_channel`

With `whatsapp`, every code asked for by SMS goes by WhatsApp instead. The rule that WhatsApp waits for the second resend is off while it is on.

- **The api** changes the channel in one place, `issueOtp`, before it writes the `otp_requests` row, so the row, the log codes and the answer's `channel` all say `whatsapp`.
- **"Resend code"** also goes by WhatsApp. SMS isn't offered: if SMS worked, the switch would be off.
- **All uses follow it:** sign-in, phone change, export, deletion, and the web deletion page.
- **Limits stay the same:** 3 in 10 minutes, 5 a day.

**What it can't do.** A member with no WhatsApp on that number gets no code. Meta accepts the message first and reports the failure later, to a webhook we don't have, so the api can't tell them.

**The words.** P-OTP says "We sent it to {{phone}}." and never says how, so a member would look in their SMS messages. The answer already carries `channel`; the app would read it and use a second line. That line is an owner question (§7). Versions without it still work, but say nothing about WhatsApp.

## 4. Switch 2: `otp.hold`

With `true`, `POST /auth/otp/send` and the web deletion page's code step stop before anything is written or sent:

- the answer is `503` with a new code, `otp_on_hold`, and `Retry-After`;
- **no `otp_requests` row is written**, so nobody uses up their 3 or 5 tries during the outage, and everyone can sign in the moment it ends;
- codes already sent can still be entered; sessions, refresh and sync aren't touched;
- the answer is the same for every number, so it says nothing about who has an account.

The app shows an api message as it is sent, so the words reach every version. They are an owner question (§7).

It also replaces `otp.require_attestation` as the first step against SMS pumping: it stops the cost at once, at the price of stopping real sign-ins too.

**Deletion has to stay possible.** On hold, a member who isn't signed in can't ask for deletion on the web, because that needs a code. The support route in [retention.md §7.1](../compliance/retention.md) is the way round it, and support should be told when the switch goes on.

## 5. What not to build for launch

| Named in the runbook | Why not |
|---|---|
| `otp.whatsapp_after_resend` | Saves one resend, about 30 seconds, and only in the "slow but arriving" case. Switch 1 covers it if it gets bad |
| `otp.require_attestation` | Can't work yet: the send request has no attestation field, and the app has no attestation (ADR 0316). Refusing phones that fail it would also shut out real members |
| `auth.banner` | Needs an app version that reads it, and words typed by staff during an incident. Switch 2 tells every version, with words approved in advance |
| Moving to WhatsApp automatically when SMS fails | The best member experience, but a wrong trigger moves everyone. Look at it again after two weeks of real failure numbers |

## 6. Building it

One contract change, then one api change, then one app line. All need the owner's yes, because `packages/contracts` and `packages/db` are owner-only.

| Step | Where | What |
|---|---|---|
| 1 | `packages/contracts` | Two rows in `CONFIG_KEY_SPECS` (`editRole: admin`), the error code `otp_on_hold`, the 503 on the web route |
| 2 | `packages/db` | A migration that publishes a config version with both keys at their defaults. The console refuses to add a key, so without it they can't be switched on |
| 3 | `apps/api` | Read both in `issueOtp`. Tests: each purpose under each value; hold writes no row; old codes still verify; the switch changes the next request |
| 4 | `apps/mobile` | The WhatsApp line on P-OTP, by `channel` |
| 5 | Runbook | §4 and §7 name these two switches and how to change them; a rehearsal on staging with real numbers |

**Running cost:** one extra small database read for each code sent. No new service, dependency or monthly charge. WhatsApp codes are charged by Meta per message; the rate isn't checked here.

**Not solved by either switch:** codes that are accepted and never arrive raise no alert, because the api receives no delivery reports ([runbook §2](runbooks/otp-provider-outage.md)). A person has to notice and switch.

## 7. Owner questions

1. **Build these two before launch?** Recommended: yes. Without switch 1, a full SMS outage stops every new sign-in even while WhatsApp works.
2. **The line on P-OTP when the code went by WhatsApp.** Recommended: "We sent it to {{phone}} on WhatsApp."
3. **The words while sign-ins are on hold.** Recommended, from the runbook: "Codes are delayed right now. Please try again in a little while."
4. **Who may switch them?** Recommended: admin only, like all config, with two people holding the role so that one is always reachable.
5. **Take `otp.whatsapp_after_resend`, `otp.require_attestation` and `auth.banner` out of the runbook?** Recommended: yes, so nobody looks for them during an outage.
