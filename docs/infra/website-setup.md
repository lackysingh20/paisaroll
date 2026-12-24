# paisaroll.com website setup

DNS records, certificates, the `.well-known` files the apps need, and the web pages the stores and the law require (D17: we control paisaroll.com's DNS and hosting).

Draft 1 · 6 Dec 2026 · Owner: orchestrator. Builders:
- WS4: API and admin DNS, certificates.
- Website owner (D17): site host, pages, `.well-known` files.
- WS2: APIs for the deletion page and invite codes.
- WS3: app entitlements and intent filters.

**Status:** paisaroll.com is live (the quiz site), but **where its DNS and hosting live is unknown** (open question Q7). Every record below is added by hand at the DNS host until WS4 can manage it in Terraform (`infra/README.md` "DNS records needed").

## 1. What the site must serve

| Path or host | What | Needed by | Section |
|---|---|---|---|
| `api.paisaroll.com`, `admin.paisaroll.com` (+ staging) | Google Cloud load balancer | API and admin console | §2–3 |
| `/.well-known/apple-app-site-association` | iOS universal links and domain-bound OTP codes | iOS app | §4.1 |
| `/.well-known/assetlinks.json` | Android App Links | Android app | §4.2 |
| `/delete-account` | Account deletion on the web (W-01) | Google Play policy | §5 |
| `/r/{code}` | Invite landing (W-02) | Referrals (journeys J9) | §6 |
| `/privacy`, `/terms`, `/grievance`, `/disclaimer` | Legal pages (W-03) | DPDP, both stores, the consent notice | §7 |
| `/support` | FAQ, WhatsApp and phone (D12) | Apple's support URL; users | §7 |
| `/.well-known/security.txt` | Security contact (optional) | Researchers | §7 |

## 2. DNS records

These match WS4's table (`infra/README.md`). WS4 owns the API and admin rows. The output `load_balancer_ip` comes from each environment's first apply.

| Record | Type | Value | Env | Owner |
|---|---|---|---|---|
| `api.paisaroll.com` | A | prod `load_balancer_ip` | prod | WS4 |
| `admin.paisaroll.com` | A | same prod address | prod | WS4 |
| `api.staging.paisaroll.com` (PROPOSED, Q11) | A | staging `load_balancer_ip` | staging | WS4 |
| `admin.staging.paisaroll.com` (PROPOSED, Q11) | A | same staging address | staging | WS4 |
| `paisaroll.com` | CAA | Only if CAA records already exist: add `0 issue "pki.goog"` (see §3 before adding any) | both | WS4 / website owner |
| `paisaroll.com` | TXT | Google site verification for Workspace / Cloud Identity (`accounts-checklist.md` item 2) | — | Teammate |
| `paisaroll.com` | TXT | Meta domain verification (`accounts-checklist.md` item 11) | — | Teammate |
| `paisaroll.com` | MX, TXT (SPF), TXT (DKIM), `_dmarc` TXT | Values Workspace shows (`accounts-checklist.md` item 2) | — | Teammate |
| `paisaroll.com`, `www.paisaroll.com` | A/AAAA, ALIAS or CNAME | Whatever the website host specifies | — | Website owner |

Rules:
1. **No proxy or CDN in front of `api.` and `admin.`** Set them to "DNS only" at the DNS host. Google-managed certificates validate only when the A record points straight at the load balancer, and a proxy also breaks the app's certificate pinning (`docs/engineering/security.md` §7).
2. **Only the load balancer address.** No extra A or AAAA records on those names ([Google-managed certificates](https://docs.cloud.google.com/load-balancing/docs/ssl-certificates/google-managed-certs)).
3. **Low TTL while setting up** (300 seconds). Raise it to 3600 once stable.
4. **The apex must serve the `.well-known` files itself.** If the website host redirects `paisaroll.com` to `www.paisaroll.com`, iOS and Android verification fail, because neither follows redirects for these files (§8). Turn that redirect off, at least for `/.well-known/*` and `/r/*`.

## 3. Certificates and CAA

- **API and admin.**
  - WS4's load balancers use Google-managed certificates. They turn ACTIVE 15–60 minutes after DNS points at the load balancer (`infra/README.md`).
  - Google issues them from Google Trust Services (`pki.goog`) or Let's Encrypt (`letsencrypt.org`). With no CAA record, either is allowed.
- **Website.** The website host issues its own certificate, often from Let's Encrypt or its own CA. HTTPS must be valid on `paisaroll.com` and `www.paisaroll.com`.
- **CAA warning.**
  - `security.md` §7 proposes `0 issue "pki.goog"` on `paisaroll.com`, so the app can pin Google Trust Services.
  - A CAA record on the apex **also applies to the website** and every subdomain without its own CAA. If the website's certificate comes from another CA, that record would stop its renewals.
  - **Proposed:** put the `pki.goog` CAA records **on `api.paisaroll.com` and `admin.paisaroll.com` only** (a name's own CAA overrides the apex), plus the staging names. Then add an apex CAA only after checking which CA the website host uses, listing it as well.
  - This needs WS4 and security.md's agreement (§10, W2).

## 4. `.well-known` files

### 4.1 Apple: `apple-app-site-association` (AASA)

**What it does.**
- **Universal links:** `https://paisaroll.com/r/{code}` opens the app if it's installed (journeys J9).
- **Domain-bound one-time codes:** the login SMS ends with `@paisaroll.com #123456` (`docs/engineering/auth-sessions.md` §2.6). iOS offers that code in the app only when paisaroll.com is one of the app's associated domains. Apple's docs don't say which service type it checks, so we declare both `applinks` and `webcredentials` (Proposed; WS3 tests on a device).

**File** (served at `https://paisaroll.com/.well-known/apple-app-site-association`, no file extension):

```json
{
  "applinks": {
    "details": [
      {
        "appIDs": ["<TEAM_ID>.com.paisaroll.app"],
        "components": [
          { "/": "/r/*", "comment": "Invite links" }
        ]
      }
    ]
  },
  "webcredentials": {
    "apps": ["<TEAM_ID>.com.paisaroll.app"]
  }
}
```

- `<TEAM_ID>` is the 10-character Apple Team ID from `accounts-checklist.md` item 7. It's the one value to fill in before publishing.
- Only `/r/*` opens the app. `/delete-account` and the legal pages must stay in the browser.
- **App side (WS3):** the entitlement `com.apple.developer.associated-domains` lists `applinks:paisaroll.com` and `webcredentials:paisaroll.com`. The OTP field uses `textContentType="oneTimeCode"`.
- **Internal builds.** With suffixed IDs (`.preview`, `.dev`; `docs/infra/environments.md` §7, Proposed), add their app IDs to both arrays if testers need links and code autofill in those builds.

### 4.2 Android: `assetlinks.json`

**File** (served at `https://paisaroll.com/.well-known/assetlinks.json`):

```json
[
  {
    "relation": ["delegate_permission/common.handle_all_urls"],
    "target": {
      "namespace": "android_app",
      "package_name": "com.paisaroll.app",
      "sha256_cert_fingerprints": [
        "<PLAY_APP_SIGNING_SHA256>",
        "<UPLOAD_KEY_SHA256>"
      ]
    }
  }
]
```

- **Fingerprints.**
  - Both come from Play Console after the first upload (`accounts-checklist.md` item 6, step 10). They are public values in the form `AB:CD:…` (32 pairs).
  - The **app-signing** fingerprint covers store installs.
  - The **upload-key** fingerprint covers builds installed straight from EAS before Play re-signs them.
  - Add a separate entry for each suffixed internal build with its own EAS signing fingerprint, if links are needed there.
- **App side (WS3):** an intent filter with `android:autoVerify="true"` for `https` on host `paisaroll.com`, path prefix `/r/`.
- **Separate from SMS Retriever.** The OTP hash is computed from the same Play app-signing certificate, but it doesn't use this file (`auth-sessions.md` §2.6).

## 5. Account deletion page: `/delete-account` (W-01)

**Why.**
- Google Play requires a web page where users can ask for their account and data to be deleted without reinstalling the app ([Play answer 13327111](https://support.google.com/googleplay/android-developer/answer/13327111)).
- The page is entered in the Data safety form (`docs/compliance/store-policies.md` §5).

**What Play requires the page to do:**
- [ ] Name the app or developer as shown on Play: "PaisaRoll".
- [ ] Let the user ask for deletion without reinstalling the app.
- [ ] Explain the steps, including any extra ones (for example cancelling a subscription when Plus is on).
- [ ] Say what data is deleted, what is kept, and for how long.

**Flow (owner decision, conflict log row 62).** It works the same as in the app (`docs/compliance/retention.md` §7):
1. The user types their mobile number and gets an OTP.
2. They enter the code and see the confirmation screen.
3. They tap **Delete my account**.
4. The account is switched off and signed out everywhere at once.
5. Signing in within 30 days offers **Keep my account**.
6. Everything is erased on day 30.

**API gap (W1).** Contract v0 can't serve this page yet:
- `POST /privacy/delete` needs a signed-in bearer token.
- `POST /auth/otp/send` allows the `delete` purpose only for a signed-in user (`docs/engineering/auth-sessions.md` §2.2).
- **Proposed:** two web routes in contracts pass 2, `POST /web/privacy/delete/otp` (phone) and `POST /web/privacy/delete` (phone, `otpRequestId`, code).
  - They have the same OTP limits and lockouts as the app.
  - CORS is allowed only from `https://paisaroll.com`, and the api refuses a request from any other site, `www.` included. Serve the page from `https://paisaroll.com` itself.
  - The code request always takes about a second, so its timing can't show whether a number has an account. The page should show the same message for every number.
  - They are covered by Cloud Armor's per-IP limits.
  - They return the same `DeletionRequest`. The request is recorded with source `web` (`docs/product/events.md` `deletion_requested`).
- The orchestrator decides.

**Interim route.** Use this if the API isn't ready when the Play listing is submitted. Play accepts a form or email.
- The page explains deletion and offers: "Email `support@paisaroll.com` from any address with your registered mobile number, or call us 9am–9pm."
- Support verifies the number by OTP during the call or chat, then opens the request in the admin privacy queue (`docs/product/prd-v1.md` §13.5, A-05).

**Draft page text** (counsel confirms the wording, row 62):

> **Delete your PaisaRoll account**
>
> You can delete your PaisaRoll account here, without the app.
>
> 1. Enter the mobile number you use with PaisaRoll. We'll send you a code.
> 2. Enter the code and confirm.
>
> **What happens next**
> - Your account is switched off and signed out at once.
> - Changed your mind? Sign in within 30 days and choose "Keep my account".
> - On day 30 we erase your profile, answers, plan, spends, goals, bills, coins and streaks. Coins have no cash value and can't be kept.
> - After that, you can start a new account with the same number.
>
> **What we keep, and why**
> - A record of the consents you gave and of your deletion request, without your name or number, for 3 years. This lets us show we followed the law.
> - Security logs for up to 400 days. Indian law requires at least 180 days (CERT-In) and 1 year for processing logs (DPDP Rules, Rule 8(3)); the extra weeks are a safety margin.
> - Encrypted backups, which are overwritten within 30 more days.
> - A scrambled marker of your number and device for 12 months, so invite rewards can't be claimed twice.
>
> Questions? Contact our Grievance Officer at grievance@paisaroll.com.

The periods are the Proposed values in `retention.md` §1 and §3. Change the text if counsel changes them. Add a Plus line ("Cancel your subscription in Google Play or the App Store first") in the release that turns Plus on.

## 6. Invite landing: `/r/{code}` (W-02)

The invite path is `/r/{code}`, which the orchestrator confirmed on 2026-12-06. Product docs use it too (updated 2026-12-06).

| Case | What happens |
|---|---|
| App installed (Android, verified App Link; iOS, universal link) | The app opens directly on the invite and pre-fills the code on P-Name ("Invite code applied: {CODE}") |
| Android, app not installed | The page shows the code and a **Get it on Google Play** button. The Play link carries the code as an install referrer (below) |
| iPhone, app not installed | The page shows the code with a **Copy code** button and an App Store button. iOS has no install referrer. The friend types or pastes the code; the app never reads the clipboard by itself (journeys J9) |
| Invalid code | The same page without a code: "Get PaisaRoll", with store buttons. No error that confirms whether a code exists |

**Play link.** The code goes in the URL-encoded `referrer` parameter:

```
https://play.google.com/store/apps/details?id=com.paisaroll.app&referrer=utm_source%3Dreferral%26utm_medium%3Dinvite%26referral_code%3D<CODE>
```

The app reads it once with the Play Install Referrer library (needs an ADR; `prd-v1.md` §5). Referrer data is available for 90 days after install (*not verified*: current Play docs).

**Rules:**
- Accept only 6 characters `[A-Z0-9]`, case-insensitive (`prd-v1.md` §5, Proposed). Uppercase the code, and escape it before putting it in HTML or a URL. Anything else counts as invalid.
- Show **no inviter name**, number or photo (journeys J9: no friend identities).
- `noindex`, no analytics, no third-party scripts, no cookies. The page must not track (`docs/compliance/consents.md` §10).
- **During the closed beta** (D16), the Play link works only for invited testers. Proposed copy: "PaisaRoll is in early access. Ask the person who invited you for a tester invite."
- **Before the iOS app is live** (D9), show the Android button and "iPhone app coming later" (Proposed).
- The App Store link needs the App Store ID, available once the app record exists in App Store Connect.

## 7. Legal, support and security pages

| Path | Content | Source | Owner |
|---|---|---|---|
| `/privacy` | Privacy Policy: the long form of the notice in `consents.md` §4.1, processors (`dpdp.md` §7), retention (`retention.md`), rights, Grievance Officer, Data Protection Board | Act s.5; Rule 3; both stores | Business + counsel (`accounts-checklist.md` item 17) |
| `/terms` | Terms of Use | Consent notice tick 2 | Business + counsel |
| `/grievance` | Grievance Officer's name, `grievance@paisaroll.com`, response times (`dpdp.md` D16), how to escalate to the Board | Rule 9; Act s.13 | Business + counsel |
| `/disclaimer` | "PaisaRoll is not a bank, NBFC, insurer or SEBI-registered investment adviser and doesn't recommend financial products" | product rule 6; `regulatory-boundaries.md` §12 | Business + counsel |
| `/support` | FAQ, WhatsApp chat link, phone and hours (9am–9pm, D12), `support@paisaroll.com` | D12; Apple's support URL | Business |
| Every page footer | Company legal name, registered address, CIN (Proposed); links to the pages above | Apple organisation enrolment; D&B name match (`accounts-checklist.md` item 1) | Website owner |
| `/.well-known/security.txt` (optional) | `Contact: mailto:security@paisaroll.com`, `Expires:` a date within a year (RFC 9116) | Proposed | Website owner |

- The app opens the legal pages in an in-app browser (`prd-v1.md` §10.9).
- Text approved by counsel also goes into the `content` table with a version (`consents.md` §5), so app and web stay the same.

## 8. Serving rules

| Rule | Applies to |
|---|---|
| HTTPS only, valid certificate, TLS 1.2+ | Everything |
| **HTTP 200 with no redirects**, at exactly the paths above, on the apex `paisaroll.com` | Both `.well-known` files |
| `Content-Type: application/json` | Both `.well-known` files. The AASA file has no `.json` extension, so the host must be told its type |
| No login wall, cookie wall, bot challenge or geo-block | Both `.well-known` files and `/r/*`. Apple fetches the AASA through its own CDN, and Google's verifier fetches `assetlinks.json` |
| AASA at most 128 KB | AASA |
| Valid JSON (no comments outside the AASA `comment` fields, no trailing commas) | Both |
| `X-Robots-Tag: noindex` or `<meta name="robots" content="noindex">` | `/r/*`, `/delete-account` |
| No third-party scripts or trackers | `/r/*`, `/delete-account` |
| Security headers below (**Proposed**) | `/delete-account` |

**`/delete-account` sends these headers itself.** The api sets its own on every answer (`security.md` §8; `web-delete-hardening.test.ts`), but the page is served by the website's host, so its host must be told:

```
Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; connect-src https://api.paisaroll.com; form-action 'none'; base-uri 'none'; frame-ancestors 'none'
Strict-Transport-Security: max-age=31536000
X-Content-Type-Options: nosniff
Referrer-Policy: no-referrer
Cache-Control: no-store
```

- The page takes a phone number and a code, so nothing from another site may run on it or frame it. Keep scripts and styles in files: the policy blocks inline ones.
- The page reads no answer it can't explain the same way for every number (§5). Check it once it's live: `curl -sI https://paisaroll.com/delete-account`.

**Caching.**
- Apple's CDN caches the AASA file and refreshes it on its own schedule (*not verified*: how long). Check what Apple holds with the CDN URL in §9.
- WS3 can use the associated-domains developer mode on test devices to bypass the cache.

**If the site host can't follow these rules** (no extensionless JSON, forced redirects), there are two options:
- Move the site to a host that can.
- Serve the `.well-known` files and `/r/*` from a path-routed backend.

A different subdomain would also need a different domain in the OTP SMS (`@paisaroll.com`) and the app entitlements, and a new DLT template. So moving hosts is the simpler fix. The website owner decides once Q7 is answered.

## 9. How to test

Run after every change. WS9 records the output as release evidence.

| Check | Command or step | Expect |
|---|---|---|
| DNS | `dig +short api.paisaroll.com A` (and `admin.`, staging names) | Only the load balancer IP |
| CAA | `dig +short CAA paisaroll.com` and `dig +short CAA api.paisaroll.com` | Matches §3 |
| API certificate | `openssl s_client -connect api.paisaroll.com:443 -servername api.paisaroll.com </dev/null 2>/dev/null \| openssl x509 -noout -issuer -dates` | Google-issued, in date |
| API health | `curl -sS https://api.paisaroll.com/health` | `{"status":"ok"}` (every service's health path is `GET /health`; `docs/engineering/api.md`) |
| AASA served | `curl -sSI https://paisaroll.com/.well-known/apple-app-site-association` | `HTTP/2 200`, `content-type: application/json`, no `location:` header |
| AASA content | `curl -sS https://paisaroll.com/.well-known/apple-app-site-association \| python3 -m json.tool` | Valid JSON; the real Team ID |
| Apple's cached copy | `curl -sS https://app-site-association.cdn-apple.com/a/v1/paisaroll.com` | The same content |
| assetlinks served | `curl -sSI https://paisaroll.com/.well-known/assetlinks.json` | 200, `application/json`, no redirect |
| Google's view | `curl -sS "https://digitalassetlinks.googleapis.com/v1/statements:list?source.web.site=https://paisaroll.com&relation=delegate_permission/common.handle_all_urls"` | A statement for `com.paisaroll.app` with both fingerprints |
| Android verification on a device | `adb shell pm verify-app-links --re-verify com.paisaroll.app`, then `adb shell pm get-app-links com.paisaroll.app` | `paisaroll.com: verified` |
| Universal link on iPhone | Tap `https://paisaroll.com/r/TEST01` in Notes or Messages | The app opens with the code applied |
| Domain-bound code on iPhone | Request a login code on a release build | The keyboard offers the code from the SMS |
| Invite referrer | Install from an internal-testing Play link carrying `referrer=…referral_code%3DTEST01` | P-Name shows "Invite code applied: TEST01" |
| Deletion page | Run §5 with a test number on staging | Request scheduled; signing in within the window offers "Keep my account" |
| Pages | Open `/privacy`, `/terms`, `/grievance`, `/disclaimer`, `/support` on a phone | Load over HTTPS; footer shows the legal name |

## 10. Conflicts and open questions

| # | Item | Proposal | Who |
|---|---|---|---|
| W1 | The web deletion flow has no API in contract v0 (needs a token; the `delete` OTP purpose needs sign-in) | Two web routes (§5); interim support route | Orchestrator (contracts pass 2); WS2 |
| W2 | An apex CAA `pki.goog` (`security.md` §7; WS4 README) would also bind the website's certificate | CAA on `api.` and `admin.` names; apex CAA only after checking the site host's CA | WS4; security owner |
| W3 | Product docs used `/i/{code}` (`screens.md` W-02, `prd-v1.md` §9, journeys J9) | Done: updated to `/r/{code}` on 2026-12-06 | Orchestrator |
| W4 | DNS host and site host unknown (Q7); apex-to-www redirects unknown | Owner answers Q7; check the redirect | Owner; teammate |
| W5 | `infra/README.md` "Conventions" said services answer `GET /healthz`. The cross-session ruling and `api.md` say `GET /health` | Fixed on `ws4/infra` (6928e03); lands with WS4's PR | WS4 |
| W6 | Staging hostnames are WS4's PROPOSED `api.staging.` / `admin.staging.` (Q11) | Used here as proposed | Owner |

## 11. Sources

- plan D9, D12, D16, D17, D20; `docs/business/open-questions.md` Q7, Q11; conflict log row 62.
- WS4: `infra/README.md` (DNS records, certificates 15–60 minutes), `infra/terraform/envs/*/env.tf` (hostnames).
- `docs/engineering/auth-sessions.md` §2.2, §2.6; `docs/engineering/security.md` §7; `docs/engineering/api.md` (health path); `docs/infra/environments.md` §7.
- `docs/product/screens.md` W-01–W-03; `prd-v1.md` §5, §10.7–10.9, §13.5; `journeys.md` J9, J13; `events.md`.
- `docs/compliance/` (all files); `docs/plans/accounts-checklist.md` items 1, 2, 6, 7, 11, 17.
- [Google-managed certificates](https://docs.cloud.google.com/load-balancing/docs/ssl-certificates/google-managed-certs); [Play account deletion 13327111](https://support.google.com/googleplay/android-developer/answer/13327111); Apple's associated-domains and AASA documentation (developer.apple.com); Android App Links verification (developer.android.com); RFC 9116 (security.txt).
