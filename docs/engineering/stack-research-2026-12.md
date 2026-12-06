# Stack, platform and compliance research (Dec 2026)

> Compiled 2026-12-05 during planning. Every claim links to its source; items marked *(search-only)*, *(computed)* or *(inference)* were not confirmed on a fetched page. Versions and rules change: re-check a source before relying on it for a decision.

I've finished the research. The deliverable is below: about 2,100 words of body text, followed by the source list.

# Stack research for an Indian consumer fintech app (state as of 5 Dec 2026)

**Overall recommendation:**
- **App:** Expo SDK 58 with React Native 0.88, which runs only on the New Architecture. Animation uses Reanimated 4, Skia, the new Rive runtime and Lottie.
- **Offline storage:** expo-sqlite plus Drizzle, with a custom outbox sync to Postgres. PowerSync is the fallback.
- **Payments:** RevenueCat on top of the Apple and Google store billing systems.
- **Login:** MSG91 SMS OTP plus WhatsApp OTP, with SMS auto-read on Android and code autofill on iOS.
- **Backend:** Hono with oRPC contracts, Drizzle and pg-boss, on AWS Mumbai (ECS Express Mode plus RDS Multi-AZ).
- **Repo and tests:** a pnpm 12 and Turborepo monorepo. Vitest and fast-check for logic, Jest with React Native Testing Library for components, Maestro for end-to-end.

## 1. Cross-platform

| Layer | Recommended (version) | Alternative | Why | Key risks |
|---|---|---|---|---|
| App framework | **Expo SDK 58**, released 15 Oct 2026. Latest `expo` 58.1.1 uses RN 0.88.1 and React 19.3. Minimum iOS 16.4, Android 7, targetSdk 36. | Flutter 3.50 (11 Nov 2026, Dart 3.14) | TypeScript end to end. The `engine` package runs unchanged in the app and in Node, so it is tested once. | RN 0.82+ runs only on the New Architecture, and the old opt-out flags are ignored. Hermes V1 became the default in RN 0.84 and caused a memory regression in Reanimated/Worklets (fixed in expo@57.0.9), so test each SDK upgrade for a while before shipping. Expo officially ships 3 SDKs a year, but 2026 had four (55 Feb, 56 May, 57 Jun, 58 Oct). Each SDK is supported for about a year. |
| Routing | **Expo Router** (now versioned with the SDK: 58.0.34). Since SDK 56 it no longer depends on react-navigation. SDK 58 made data loaders, SSR, middleware and native tabs stable. | React Navigation | File-based routes give each parallel coding session a clear area of the app to own. | Breaking API changes each SDK (for example, `withLayoutContext` is deprecated in SDK 58). |
| Build and release | **EAS Production plan, $199/mo**: $225 build credit, 50k update MAU, SSO. Other tiers: Free (15+15 builds, 1k MAU), Starter ($19 + $45 credit, 3k MAU). Overage is $0.005/MAU; builds cost $1–4. | Fastlane + CodePush-style self-hosting | Over-the-air update channels, percentage rollouts, rollback by republishing, runtime-version gating. Hermes bytecode diffing is on by default since SDK 56; Expo estimates about 75% smaller downloads, though its docs still call it beta. | Updates must still follow store review rules. At about 30k MAU (10k DAU), Starter would cost more than Production. |
| UI-thread animation | **Reanimated 4.8.1** (latest on npm; the compatibility table also lists 4.9 for RN 0.87–0.89 with worklets 0.14/0.15) | — | CSS-style animations and transitions; runs worklets on the UI thread. | New Architecture only; versions must match worklets exactly. |
| Custom drawing | **@shopify/react-native-skia 2.14.0** (requires React ≥19, RN ≥0.78, Reanimated ≥4) | — | Shaders, charts, particle effects | Large binary size |
| Interactive animation | **@rive-app/react-native 0.5.20** (built on Nitro modules; needs nitro-modules ≥0.35.10 <0.38; RN ≥0.78; Expo ≥53 development build) | Legacy `rive-react-native` 9.8.6 (not marked deprecated) | State machines plus **data binding through View Models**. This suits streak, coin and level animations. | Still pre-1.0. State-machine inputs, events and text-run APIs are **deprecated and throw errors from 0.5.0**, so design .riv files around View Models from the start. In the Rive editor, free-plan exports show a splash screen; the Cadet plan ($9/seat) removes it. Runtimes are MIT-licensed. |
| Simple vector animation | **lottie-react-native 7.5.1** (RN ≥0.84, React ≥19.2, optional dotLottie) | — | Cheap to produce for celebration animations | LottieFiles pricing is unclear (sources conflict). |

**Flutter comparison:** Flutter's Impeller renderer gives very consistent animation, and its 2026 roadmap says it will finish the Android migration and remove the old Skia backend on Android 10+. Rive's Flutter runtime is first-class. The cost is that the TypeScript calculation engine cannot be shared. You would have to rewrite it in Dart or embed a JS engine, which means two implementations to keep in sync and test. Pick Flutter only if animation quality on cheap Android phones (a large share of the Indian market) matters more than having one engine. Either way, plan a performance budget for low-end Android devices.

## 2. Offline-first storage

- **Recommended: expo-sqlite (~58.0.18) + Drizzle + a custom outbox sync.**
  - expo-sqlite supports SQLCipher encryption through a config plugin, change listeners, and session/changeset extensions.
  - Drizzle's latest stable is 0.45.4. Its Expo docs now tell you to install the 1.0 RC. It provides `useLiveQuery` and migrations bundled into the app.
  - Why custom sync: the expense log has one writer per user and little conflict risk.
  - Sync design: client-generated UUIDv7 IDs, append-only expense events, tombstones for deletes, idempotency keys, and a server cursor for pulls.
  - The coins and streaks ledger stays **server-authoritative**; the app only shows optimistic "pending" values.
  - Risk: you own sync correctness, so it needs property tests and fault-injection tests.
- **Alternative: PowerSync.**
  - React Native SDK 2.4.2. Its op-sqlite peer range is ≥17.1 and <19, while op-sqlite itself is already at 19.0.7.
  - The Drizzle driver is still beta and does not support unique constraints, foreign keys or cascades.
  - PowerSync Cloud has an **India region (ap-south-1)**. Plans: Free (2 GB synced, 50 concurrent clients), Pro from $49, Team from $599.
  - The self-hosted Open Edition is source-available under the Functional Source License (FSL), becomes Apache-2.0 after 2 years, and is labelled beta.
- **Avoid for the core ledger:**
  - **WatermelonDB:** latest is 0.28.0, the GitHub repo lists no releases, and New Architecture support is unclear.
  - **Legend-State:** 2.1.15 is stable but v3 is still at beta.48.
  - **TinyBase 10.1.0:** fine for small reactive state, not for relational ledger data.
  - **MMKV 4.3.2 (Nitro):** use only for preferences and cache.
  - **Auth tokens** go in the Keychain/Keystore via expo-secure-store.

## 3. Subscriptions and payments

**Apple (India storefront):**
- In-app purchase is required to unlock features or subscriptions (guideline 3.1.1).
- External purchase links are only allowed through entitlements in specific storefronts. Only the **US** storefront has no restriction; India has no link-out.
- Commission is 30% standard. It is **15%** under the Small Business Program (proceeds ≤$1M) and for subscriptions after their first year.
- Access bought on the web must also be sold as an in-app purchase (3.1.3(b)).
- Paid benefits cannot depend on "checking in a set number of times" (3.1.2(a)). This matters for streak mechanics.
- India's competition regulator (CCI) has an App Store case pending. The Delhi High Court barred a final order until at least 15 Jul 2026; I found no final order since.

**Google Play (India):**
- Auto-renewing subscriptions pay a **15%** fee.
- User Choice Billing gives a **4% lower** fee (for example, 11%). Play Billing must still be offered alongside, and you need PCI DSS certification and must report each transaction within 24 hours.
- Google's new fee split (10% service fee plus 5% billing fee; subscriptions at 10%) started 30 Jun 2026 in the US, EEA and UK, and 30 Sep 2026 in Australia and Japan. **No India date has been published.**
- Play Billing Library 8 has been mandatory for new apps and updates since 31 Aug 2026.
- The Supreme Court reserved its verdict on developers' Play billing suits on 4 Dec 2026.

**Recommendation:**
- **Recommended: RevenueCat.** Free below $2.5k monthly tracked revenue, then 1% of it. `react-native-purchases` 12.1.0 needs RN ≥0.88, which matches SDK 58.
  - Webhooks: authorization header or HMAC signature, 5 retries over about 80 minutes. Handle events idempotently and re-fetch the subscriber from the API after each one.
  - RevenueCat has no dedicated APIs for Google's alternative billing.
- **Alternative:** build it yourself on StoreKit 2 and Play Billing 8, with App Store Server Notifications and Google's real-time developer notifications.

**Razorpay is useful only for:**
- Android User Choice Billing later. The saving is about 4 points minus the payment gateway fee, which is a small gain for the PCI and engineering cost.
- Web checkout, but you cannot steer iOS users to it from inside the app in India.
- Real-world services or loans.

Recurring mandates fall under RBI's E-mandate Framework 2026 (21 Apr 2026), which requires a pre-debit notice at least 24 hours before each charge.

## 4. Login (phone OTP)

**Providers:**
- **Recommended: MSG91 SMS** (list price ₹0.25 falling to ₹0.16 per SMS with volume, plus 18% GST; "up to ₹0.13" negotiated).
- **Add a WhatsApp authentication template** as primary or fallback.
  - Meta has priced per message since 1 Jul 2025.
  - The India authentication rate of about ₹0.115 comes from vendor blogs only.
  - Indian businesses must **move WhatsApp billing to INR by 31 Dec 2026**.
- **Alternative: Gupshup.** Pricing looks comparable but only vendor sources say so.
- **Avoid Firebase Phone Auth for India.** Third parties report about $0.07 per SMS.

**TRAI DLT registration rules:**
- Every template variable must be type-tagged. The direction was issued 18 Nov 2025 with a 60-day window, after which non-compliant messages are rejected.
- Templates must be at least 30% fixed text.
- Templates unused for 90 days are deactivated.
- URLs, APK links and callback numbers must be whitelisted (since 1 Oct 2024).
- The Third Amendment (18 Sep 2026) requires misused headers or templates to be suspended within 6 hours.

**Auto-reading the code:**
- **Android:** the SMS Retriever API. The SMS needs an 11-character app hash, must be ≤140 bytes, and the hash must not be computed on the device. The SMS User Consent API is the alternative.
- **iOS:** set `textContentType="oneTimeCode"` and make the last line of the SMS `@yourdomain #123456`, with associated domains configured. Forum reports say multi-box OTP inputs are buggy on iOS 26, so use one input field.

**Truecaller one-tap:**
- The Android OAuth SDK 3.x is free per Truecaller's FAQ and uses OAuth with PKCE. I couldn't confirm iOS support.
- On iOS, a third-party login can trigger guideline 4.8, which requires an equivalent privacy-preserving login option. Offer it on Android only.

**Session design:**
- RFC 9700 (Jan 2025) says refresh tokens for mobile apps **must** be either bound to the device or rotated.
- Access tokens: JWTs valid 10–15 minutes, signed with rotating keys (JWKS `kid`).
- Refresh tokens: opaque, stored hashed, rotated on every use. Reuse of an old token revokes the whole token family.
- Store the refresh token in the Keychain/Keystore. Keep a server-side session table so users can log out other devices.
- Require a fresh OTP for changing the phone number, exporting data and deleting the account.
- OTP rules: 5-minute expiry, at most 5 attempts, rate limits per phone number, IP and device.
- Add App Attest / Play Integrity against SMS-pumping fraud (standard practice; not researched here).

## 5. Compliance facts (not legal advice)

**DPDP Act and Rules:**
- **Dates and penalties:**
  - The Rules were notified in G.S.R. 846(E), dated 13 Nov 2025 (PIB gives 14 Nov).
  - Data Protection Board provisions took effect immediately. Consent-manager rules took effect **13 Nov 2026**; the registration portal is open, but the Board's members had not been publicly appointed as of 22 Nov 2026.
  - All core obligations start **13 May 2027**.
  - Maximum penalties: ₹250 crore for security failures, ₹200 crore for breach-notice or children's-data failures, ₹50 crore for anything else.
- **Consent notice:** standalone and plain-language, with a *specific* description of the data and each purpose, and how to withdraw consent, exercise rights and complain to the Board. The Act requires it to be available in English or any Eighth Schedule language.
- **Breach notification:** tell affected users "without delay." Notify the Board without delay, then send a **detailed report within 72 hours**.
- **Retention:** keep personal data, traffic data and processing logs for **at least 1 year**. The 3-year inactivity erasure rule applies only to large e-commerce, gaming and social-media platforms.
- **Rights requests:** must be answered within 90 days.
- **Significant Data Fiduciary:** only applies if the government designates you. It then requires an annual impact assessment and audit, algorithm due diligence, and possibly local storage of specified data.
- **Children:** verifiable parental consent is required for anyone under 18. Gate the app at 18+.
- **2026 amendment:** a Removal of Difficulties Order (5 Oct 2026, secondary source) changed wording only, not timelines. A proposal to shorten the timeline to 12 months was never notified.

**CERT-In (already in force):** report cyber incidents within **6 hours** and keep **180 days of logs inside India** (2022 directions).

**RBI digital lending (only if you add loan referrals):**
- The Digital Lending Directions (8 May 2025) were folded into the **NBFC Credit Facilities Directions, 28 Nov 2025 (Chapter III)**.
- The lender stays fully liable for its loan service provider (LSP), and LSP fees are paid by the lender, not the borrower.
- Data collection needs explicit consent with an audit trail. The app may not access contacts, files, media or call logs.
- **All data must be stored on servers in India**; anything processed abroad must be brought back within 24 hours.
- Platforms showing several lenders must present offers neutrally (from 1 Nov 2025).

**Google Play, loan apps in India:**
- Apps must be on RBI's list of digital lending apps: new apps from 30 Oct 2025, existing apps by 28 Jan 2026. Facilitator apps get listed through their NBFC partner.
- The store description must name every NBFC and bank partner, and the app must use the Finance category.
- Every app must complete the Financial Features declaration.

**SEBI investment-adviser boundary** (regulations as amended to 25 Nov 2025):
- "Investment advice" covers advice on dealing in *securities* and portfolios of securities, and it **includes "financial planning"**: analysing a client's situation and goals and recommending strategies.
- Advice through mass media widely available to the public is excluded, as are trading calls.
- "Investment products" was removed from the definition in Dec 2024.
- In practice:
  - A budget, an emergency-fund target or an "investable surplus" figure is fine.
  - A **paid** Plus tier that recommends specific funds, SIPs or an allocation across securities is likely investment advice and needs SEBI registration, or a partnership with a registered adviser.

**IRDAI insurance boundary:**
- Soliciting insurance or passing leads for money requires registration as an intermediary (corporate agent, broker, insurance marketing firm or web aggregator).
- The Intermediaries Amendment Regulations (30 Jul 2026) add revenue-linked fees, including "other receipts" from insurers, and per-policy traceability from **1 Jan 2027**.
- Generic "consider term cover" education is lower risk.

**RBI payment-data localisation** (2018 circular): binds payment system operators (Apple, Google, Razorpay), not your app, unless you operate a payment system.

**Credit bureaus:** RBI's Jan 2025 directions say bureaus may share data with entities that are not specified lenders only with the user's consent and after due diligence, and the recipient may keep it for **at most 6 months** (secondary source).

**Apple guidelines:**
- 5.1.1(ix): finance apps must be submitted by a **legal entity**, not an individual developer account.
- 3.2.1(viii): "money management" apps "should be submitted by the financial institution" and be licensed. This is a review risk, so position the app as a budgeting tool.
- 3.2.2(ix): loan apps must cap APR at 36% and cannot require full repayment in 60 days or less.
- 5.1.1(v): account deletion must be available inside the app.

**Consumer protection:** the CCPA's dark-pattern guidelines ban "subscription traps" (hard-to-cancel subscriptions) among 13 patterns, and a June 2025 advisory asked platforms to self-audit.

## 6. Hosting in India

| | **AWS (recommended)** | GCP (alternative) |
|---|---|---|
| Regions | ap-south-1 Mumbai as primary, ap-south-2 Hyderabad for disaster recovery (check each service is available there) | asia-south1 Mumbai, asia-south2 Delhi |
| Containers | **ECS Express Mode** (Nov 2025; no extra charge; one load balancer shared by up to 25 services). **App Runner stopped taking new customers on 30 Apr 2026.** | Cloud Run. Corrected 2026-12-07: Mumbai (asia-south1) is Tier 1 and only Delhi (asia-south2) is Tier 2 (Google's Cloud Run locations page). WS4 uses request-based billing (`cpu_idle = true`); prices in `docs/infra/costs.md` §3. |
| Postgres | RDS PostgreSQL Multi-AZ. Aurora Serverless v2 can scale to 0 and auto-pause, which suits staging. | Cloud SQL with high availability |
| Redis | ElastiCache Serverless Valkey (from about $6/mo); optional | Memorystore for Valkey |
| Jobs and cron | pg-boss (in Postgres), plus EventBridge Scheduler if needed | Cloud Tasks / Cloud Scheduler |

**Managed alternatives:**
- **Supabase** has a Mumbai region (Pro $25 plus $10–110 compute).
- **Neon has no India region.**
- **PowerSync Cloud** has an India region.

**Rough monthly cost (my estimate, based on us-east-1 list prices; Mumbai is usually close but check the AWS calculator):**
- **Infrastructure at 10k DAU, about $250–350:**
  - Load: about 6 requests/second on average, assuming 50 API calls per user per day.
  - 3 small ARM Fargate tasks: about $45.
  - Load balancer: about $25.
  - RDS db.t4g.medium Multi-AZ plus storage: about $107.
  - NAT gateway: about $35.
  - Logs and web firewall: about $50.
- **Infrastructure at 100k DAU:** about $800–1,500.
- **Third-party at launch:**
  - EAS: $199.
  - Sentry: $26–29.
  - PostHog: $0–300, depending on event volume.
  - RevenueCat: $0 below $2.5k monthly revenue.
  - OTP: about ₹5–15k.

## 7. TypeScript backend

| Layer | Recommended | Alternative | Notes / risks |
|---|---|---|---|
| Framework | **Hono 4.13.23** on Node 22/24 | Fastify 5.12.8 or NestJS 12.6.3 (needs Node ≥20) | NestJS's module system enforces boundaries well, at the cost of more ceremony. |
| API contracts | **oRPC 1.17.3** in contract-first mode: shared contract, server must implement it fully, generates an OpenAPI spec, TanStack Query client | @hono/zod-openapi 1.6.4 (needs Zod ^4) | **ts-rest's repo was archived on 26 Oct 2026.** tRPC 11.36.4 works with React Native but is not contract-first. oRPC is a small project, so keep schemas in plain Zod 4.6.7 to stay portable. |
| ORM | **Drizzle 0.45.4** (1.0 in RC) | Prisma 7.10.1, now with a pure-TypeScript client (Prisma 8 is in RC) | Drizzle also runs on the device. |
| Job queue | **pg-boss 12.41.0**: enqueue jobs inside the same transaction as the data (has a Drizzle adapter), cron, dead-letter queue; Node ≥22.12 | BullMQ 6.7.12, which now has a Postgres backend; Redis remains its most proven option | Using pg-boss avoids running Redis at launch. |
| Monitoring | **Sentry** (`@sentry/react-native` 8.38.0; Team plan $26/mo billed annually) plus OpenTelemetry | Grafana Cloud | Strip personal data before it leaves the device. |
| Product analytics | **PostHog** (react-native 5.0.2): 1M events and 2.5k mobile session replays free per month; hosted in the US or EU only | Mixpanel (1M events free) or Amplitude (2M free, EU option) | Under DPDP, cross-border transfer is allowed unless a country is restricted (check). If you become a lender's LSP, borrower data has to stay in India. |
| Feature flags / remote config | **PostHog flags** (1M requests free) | GrowthBook (free self-hosted) or Firebase Remote Config | Statsig was bought by OpenAI (Sept 2025), which is a vendor risk. |
| Push | **expo-notifications + Expo Push Service** (600 notifications/s per project; turn on access-token security) | Direct FCM HTTP v1 and APNs | From SDK 58, notifications show while the app is in the foreground by default. |

## 8. Monorepo

- **Recommended: pnpm 12.26** (the `latest` tag; 12.27 shipped 4 Dec) **+ Turborepo 2.11.13.**
- **Alternative: Nx 24.1.1.** Its module-boundary lint rules are mature. Turborepo's `boundaries` feature is **still experimental**, which matters if you want to enforce boundaries between parallel AI sessions.
- **Points from Expo's monorepo guide** (it doesn't mention Turborepo or Nx):
  - Metro is configured automatically from SDK 52.
  - pnpm's default isolated installs work from SDK 54; if a native library breaks, fall back to `nodeLinker: hoisted`.
  - Autolinking module resolution turns on automatically from SDK 55.
  - **Duplicate React or React Native versions are not supported.** Force single versions with pnpm overrides.
- **Suggested layout:**
  - `apps/mobile`, `apps/api`
  - `packages/engine`: pure, deterministic TypeScript with no I/O
  - `packages/contracts`: Zod schemas and the oRPC contract
  - `packages/db`
  - `packages/sync-protocol`

## 9. Testing

- **Calculation engine and backend:** Vitest 5.1.2.
- **Money maths:** fast-check 4.11.0 property tests. Check that totals are preserved, nothing goes negative, rounding stays within bounds, and sync merges are idempotent.
- **App components:** Jest 30.5.2 with jest-expo, plus React Native Testing Library 14.1.1 (React ≥19, RN ≥0.78, uses `test-renderer`). RN 0.85 shipped a new Jest preset package.
- **End-to-end:**
  - **Recommended: Maestro.** It runs as an EAS Workflows job, which Expo's docs label alpha, at $0.05 per test plus minutes.
  - **Alternative:** Detox 20.51.4.
- **Money storage:**
  - Store amounts as integer paise: BIGINT in Postgres, INTEGER in SQLite.
  - Use a branded `Paise` type with a `Number.isSafeInteger` check, and never floats.
  - Split amounts with the largest-remainder method so the parts always add up exactly.

## Facts that change business decisions

1. **Plus margins:** Apple and Google both take about 15% on subscriptions, so ₹99 nets about ₹84 before taxes (GST was not researched). Apple's **monthly billing with a 12-month commitment** is available in every storefront except the US and Singapore, including India (iOS 26.4+). That lets you sell ₹599/yr as roughly ₹50/month.
2. **Google User Choice Billing saves only about 4 points minus gateway fees,** so skip it at launch. Model a 10% service + 5% billing fee scenario in case Google's new fee structure reaches India (no date announced).
3. **DPDP's hard date is 13 May 2027.** Consent notices, erasure, the 72-hour breach workflow and 1-year log retention need to be built in now. CERT-In's 6-hour reporting and in-India logs already apply.
4. **Loans are a separate regulated product,** not a feature. You need an NBFC partner that gets the app onto RBI's lending-app list, data must stay in India, there are device-permission bans, and Apple caps APR at 36%.
5. **Plus must not recommend specific securities, funds or portfolios** without SEBI investment-adviser registration. Paid insurance referrals need IRDAI intermediary registration.
6. **Automatic expense tracking from SMS is Android-only.** Play has a temporary, reviewed exception for SMS-based budgeting apps, and they may not upload non-financial SMS. iOS has no equivalent, so the two platforms won't match.
7. **Vendor changes:**
   - **ts-rest** repo archived.
   - **AWS App Runner** closed to new customers.
   - **Statsig** now owned by OpenAI.
   - **Neon** has no India region.
   - **Rive's React Native runtime** is pre-1.0.
   - **WhatsApp** billing must switch to INR by 31 Dec 2026.
8. **Apple developer account:** it must be registered to a company (guideline 5.1.1(ix)).

## Uncertain or unverified items

- The India WhatsApp authentication rate (vendor blogs only).
- Firebase Phone Auth's India price.
- Truecaller's SDK version and iOS status.
- Gupshup pricing.
- Maestro's version.
- When Google's new fees reach India.
- The CCI–Apple outcome after July 2026.
- Mumbai prices for AWS and GCP (my cost figures are estimates).
- The 2026 Removal of Difficulties Order (one secondary source).
- Header suffixes (-P, -S, -T, -G) and the 2026 OTP categorisation in DLT (vendor blogs).
- What the credit bureaus' consolidated Nov 2025 directions say in detail.

## Sources

**Fetched successfully:**
- **Expo:** expo.dev/changelog, …/changelog/sdk-58, …/sdk-57, …/sdk-56, expo.dev/pricing, docs.expo.dev/versions/latest/, …/guides/local-first/, …/guides/monorepos/, …/eas-update/introduction/, …/push-notifications/sending-notifications/, …/versions/latest/sdk/sqlite/
- **React Native:** reactnative.dev/blog, reactnative.dev/blog/2025/10/08/react-native-0.82
- **Animation:** github.com/rive-app/rive-nitro-react-native, rive.app/docs/runtimes/react-native/migration-guide, rive.app/pricing, docs.swmansion.com/react-native-reanimated/docs/guides/compatibility
- **Flutter:** docs.flutter.dev/release/release-notes, flutter.dev/blog/whats-new-in-flutter-3-50, flutter.dev/blog/flutter-darts-2026-roadmap
- **PowerSync:** powersync.com/pricing, docs.powersync.com/configuration/powersync-service/cloud-instances.md
- **Storage libraries:** github.com/Nozbe/WatermelonDB/releases, github.com/OP-Engineering/op-sqlite, orm.drizzle.team/docs/connect-expo-sqlite
- **Prisma:** prisma.io/changelog
- **Apple:** developer.apple.com/app-store/review/guidelines/, …/app-store/small-business-program/, …/app-store/whats-new/, developer.apple.com/news/
- **Google Play:** support.google.com/googleplay/android-developer/answer/112622, …/13306652, …/16604194, …/10208820, android-developers.googleblog.com/2026/06/play-expanded-billing.html
- **Payments news:** medianama.com/2026/12/223-supreme-court-google-play-billing-policy/, heise.de/-11275457
- **RevenueCat:** revenuecat.com/pricing/, revenuecat.com/docs/integrations/webhooks, revenuecat.com/blog/indias-new-subscription-rules (2021 content)
- **Messaging:** developers.facebook.com/docs/whatsapp/pricing, msg91.com/in/pricing
- **Auth standards:** datatracker.ietf.org/doc/rfc9700/
- **DPDP:** emergelegal.in/dpdp-act-update-november-2026-consent-manager-registration/, dpdpa.dcomply.in/rules/, static.pib.gov.in/…/doc20251117695301.pdf, cyrilshroff.com/…/Client-Alert-DPDP-Rules-Nov-2025.pdf, en.wikipedia.org/wiki/Digital_Personal_Data_Protection_Rules,_2025, barandbench.com/news/centre-notifies-digital-personal-data-protection-rules-2025-…
- **RBI, SEBI, IRDAI:** taxguru.in/rbi/rbi-non-banking-financial-companies-credit-facilities-directions-2025.html, sebi.gov.in/sebi_data/attachdocs/aug-2026/1785912187595.pdf, trilegal.com/…/irdai-intermediary-reforms-…
- **Hosting:** neon.com/docs/introduction/regions, supabase.com/docs/guides/platform/regions, supabase.com/pricing, aws.amazon.com/apprunner/
- **Backend libraries:** github.com/ts-rest/ts-rest/releases, orpc.dev/docs/getting-started, orpc.dev/docs/openapi/getting-started (reached via redirect from orpc.unnoq.com), docs.bullmq.io/guide/postgresql, github.com/timgit/pg-boss, github.com/pnpm/pnpm/releases
- **Vendor pricing:** posthog.com/pricing, mixpanel.com/pricing/, amplitude.com/pricing, growthbook.io/pricing, sentry.io/pricing/
- **npm registry**, `https://registry.npmjs.org/{pkg}/latest` for: @rive-app/react-native, @shopify/react-native-skia, lottie-react-native, rive-react-native, react-native-reanimated, @op-engineering/op-sqlite, react-native-mmkv, @powersync/react-native, tinybase, prisma, @prisma/client, drizzle-orm, react-native-purchases, @nestjs/core, fastify, hono, @orpc/server, @ts-rest/core, @trpc/server, @hono/zod-openapi, zod, bullmq, pg-boss, @sentry/react-native, posthog-react-native, vitest, jest, @testing-library/react-native, fast-check, turbo, nx, pnpm, detox, expo-router, expo.

**Partial results:**
- registry.npmjs.org/@nozbe/watermelondb, …/@legendapp/state and …/@ts-rest/core (full documents truncated, so no publish dates).
- instances.vantage.sh RDS page (no Mumbai price shown).
- aws.amazon.com/fargate/pricing (US East prices only).

**Failed:**
- **HTTP 403:** npmjs.com package pages (3), pib.gov.in PRID=2190014, meity.gov.in Rules PDF.
- **Timed out (twice):** developers.google.com/identity/sms-retriever/overview.
- **Could not fetch:** docs.truecaller.com.
- **Response too large:** registry.npmjs.org/drizzle-orm (full document).
- **Content truncated:** cloud.google.com/run/pricing.

**Used only from search results (not fetched):** Delhi HC / CCI–Apple coverage (medianama, storyboard18), Google's Epic-settlement coverage, Legal500 and Vinod Kothari on digital lending, PIB/TRAI pre-tagging direction and TRAI 2026 regulation, WhatsApp-rate blogs (quickauth, richautomate), Authgear/Logto on Firebase pricing, ECS Express Mode docs, Aurora scale-to-zero docs, the Cloud Run Tier-2 price table, ElastiCache Valkey launch post, Statsig/OpenAI coverage (TechCrunch), Turborepo boundaries docs, Expo's Maestro blog, CERT-In summaries, CCPA dark-pattern coverage, Medianama on the Jan 2025 credit-information directions, the Sahamati Account Aggregator pages, RBI e-mandate framework 2026, Play Billing Library deprecation FAQ, and Apple's one-time-code docs and forum threads.
