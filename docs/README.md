# Docs index

Every PaisaRoll doc, what it covers and when to read it.

- When docs disagree, `plans/master-plan.md` wins, then the newest business source (see `business/conflict-log.md`).
- A behaviour change updates its doc in the same PR.

## Status and owner values

| Status | Meaning |
|---|---|
| **Ready** | Written and current |
| **Being written** | The orchestrator is drafting it now (Phase 0) |
| **Planned** | Arrives later, from the owner named |

**Orch** means the orchestrator session.

## Start here

| Doc | What it covers | Read when | Status | Owner |
|---|---|---|---|---|
| [`../CLAUDE.md`](../CLAUDE.md) | Rules for everyone working in the repo | Always, first | Ready | Orch |
| [`plans/master-plan.md`](plans/master-plan.md) | Approved V1 plan: decisions C1–C9, D1–D20, scope, journey, UX, stack, infra, compliance, workstreams | Before any task (§2–3 at least) | Ready | Orch |
| [`plans/STATUS.md`](plans/STATUS.md) | Status of every workstream and external dependency | Checking progress | Ready | Orch |
| [`business/product-brief.md`](business/product-brief.md) | What PaisaRoll is, for whom, why it wins, business model, KPIs | Onboarding, product questions | Ready | Orch |

## Business

| Doc | What it covers | Read when | Status | Owner |
|---|---|---|---|---|
| [`business/source/`](business/source/) | The 11 original business documents, byte-for-byte, with a sha256 index | You need the original wording | Ready | Business (never edited) |
| [`business/conflict-log.md`](business/conflict-log.md) | Where the sources disagree and how each case is resolved | Two docs say different things | Ready | Orch |
| [`business/open-questions.md`](business/open-questions.md) | Questions only the business can answer, with labelled proposals | You hit an undefined rule or threshold | Ready | Orch |
| [`business/glossary.md`](business/glossary.md) | Shared terms (Roll, bridge, plank, paise…) | Naming things in code or copy | Ready | Orch |
| [`glossary.md`](glossary.md) | Every screen, journey, decision, notification and job ID, in one line each | You meet an ID you don't know | Ready | Lane Q |

## Product

| Doc | What it covers | Read when | Status | Owner |
|---|---|---|---|---|
| `product/prd-v1.md` | V1 requirements by feature area, with acceptance criteria | Building any feature | Being written | Orch |
| `product/journeys.md` | Stage-by-stage user journey and unlocks | Designing flows, notifications | Being written | Orch |
| `product/screens.md` | Every screen (P-… ↔ Shugyo S-…), with its states | Building a screen | Being written | Orch |
| `product/categories.md` | Spend categories, buckets, remapping | Tracker, parser, insights | Being written | Orch |
| `product/notifications.md` | Push rules, quiet hours, copy rotation | Notifications work | Being written | Orch |
| `product/events.md` | PII-free analytics events and KPIs | Adding analytics | Being written | Orch |
| `product/copy-style.md` | Voice and tone, Hinglish, banned patterns | Writing any user-facing text | Being written | Orch |

## Design

| Doc | What it covers | Read when | Status | Owner |
|---|---|---|---|---|
| [`design/research.md`](design/research.md) | Cited UX research pack behind every pattern | Justifying a design choice | Ready | Orch |
| `design/brand-and-tokens.md` | Colour, type, spacing, radii, elevation, dark theme | Styling anything | Being written | Orch |
| `design/components.md` | Component specs and states | Building UI | Being written | Orch → WS3 |
| `design/motion-haptics.md` | Durations, easing, Reduce Motion, haptics map | Animating anything | Being written | Orch |
| `design/accessibility.md` | WCAG 2.2 AA rules, screen-reader amounts, 200% text | Every UI PR | Being written | Orch |
| `design/art-direction.md` | Brief for the commissioned 3D/Rive art | Art work, `<BridgeScene>` | Being written | Orch |

## Engineering

| Doc | What it covers | Read when | Status | Owner |
|---|---|---|---|---|
| [`engineering/stack-research-2026-12.md`](engineering/stack-research-2026-12.md) | Stack research and versions behind master plan §6 | Questioning a stack choice | Ready | Orch |
| [`engineering/onboarding.md`](engineering/onboarding.md) | From a fresh computer to a green gate | Your first day | Current | Lane Q |
| `engineering/architecture.md` | System architecture and service boundaries | Cross-service work | Being written | Orch |
| `engineering/engine-spec.md` | Every engine rule, formula and test vector, traced to sources | Touching money logic | Being written | Orch → WS1 |
| `engineering/engine-rounding.md` | Every place the engine rounds, with the spec line that allows it | Changing a formula, or adding a rounding | Current | WS1 |
| `engineering/data-model.md` | Tables and relationships, from `packages/db` | Touching data | Current (v0, platform tables) | Orch |
| `engineering/api.md` | API surface and conventions, from `packages/contracts` | Touching APIs | Current (v0, platform and admin) | Orch |
| `engineering/offline-sync.md` | Outbox, idempotency, cursors, conflict rules | Mobile data or sync | Being written | Orch |
| `engineering/auth-sessions.md` | OTP, JWT and refresh rotation, devices, attestation | Auth work | Being written | Orch |
| `engineering/security.md` | Threat model and controls (MASVS L1, OWASP) | Security-relevant work | Being written | Orch |
| `engineering/licences.md` | Which open-source licences a production dependency may have | Adding a dependency | **Proposed** | Orch |
| `engineering/testing.md` | Test strategy and pyramid, tools, golden and property tests | Writing tests | Being written | Orch |
| `engineering/observability.md` | Logs, traces, metrics, SLOs, PII redaction | Adding telemetry | Being written | Orch |
| `engineering/statement-parser.md` | Parser contract and rules | Parser or statement upload | Planned | WS5 |
| `engineering/adr/` | Architecture decision records. Numbering: Orch 0001–0099; workstream N uses N×100 to N×100+99 | Making or questioning a decision | Being written | All |
| `engineering/runbooks/` | Incident response, deploy and rollback, DB restore, OTP provider outage | On call, incidents | Being written | Orch → WS4 |

## Infrastructure

| Doc | What it covers | Read when | Status | Owner |
|---|---|---|---|---|
| `infra/environments.md` | local, staging and prod; config and secrets per environment | Deploying or configuring | Being written | Orch → WS4 |
| `infra/connection-budget.md` | How many database connections each service can open, against the limit | Changing a pool, a maximum or a database tier | Ready | Lane P |
| `infra/terraform.md` | Terraform layout, modules, workflow | Infra changes | Being written | Orch → WS4 |
| `infra/cicd.md` | GitHub Actions workflows and release flow | CI/CD changes | Being written | Orch → WS4 |
| `infra/costs.md` | Monthly cost model | Budgeting, sizing | Being written | Orch |
| `infra/website-setup.md` | DNS records, `.well-known` files, legal and deletion pages for paisaroll.com | Website or domain work | Being written | Orch |

## Compliance

| Doc | What it covers | Read when | Status | Owner |
|---|---|---|---|---|
| `compliance/dpdp.md` | DPDP Act and Rules obligations and how we meet them | Personal-data features | Being written | Orch |
| `compliance/consents.md` | Consent types, notices, withdrawal | Consent or onboarding work | Being written | Orch |
| `compliance/retention.md` | Retention and deletion schedule | Storage, export, deletion | Being written | Orch |
| `compliance/data-map.md` | Every personal column in the database: why, who sees it, where it goes, which have no retention row | Data, privacy | Built (lane Q) | Orch |
| `compliance/store-policies.md` | App Store and Play policy requirements | Store submission, account features | Being written | Orch |
| `compliance/store-data-safety.md` | DRAFT for the owner and counsel: what the code collects and sends, with the file that proves each answer | Store submission | Draft (lane Q) | Orch |
| `compliance/regulatory-boundaries.md` | SEBI, IRDAI and RBI lines we must not cross | Plan, investing or insurance copy | Being written | Orch |
| `compliance/dark-patterns-checklist.md` | CCPA's 13 dark patterns as a PR checklist | Every UI PR | Being written | Orch |

## Plans and QA

| Doc | What it covers | Read when | Status | Owner |
|---|---|---|---|---|
| [`plans/workstreams/`](plans/workstreams/) | Shared protocol and one brief per workstream (WS1–WS10) | Starting a workstream | Ready (WS6–WS10 added with contracts pass 2) | Orch |
| `plans/status/WS-<n>.md` | Each workstream's own status file | Checking one workstream | Created by each workstream | Each WS |
| `plans/accounts-checklist.md` | Exact steps for every external account (stores, GCP, MSG91/DLT, WhatsApp, EAS…) | Setting up accounts | Being written | Orch |
| [`qa/`](qa/) | Device matrix, audits, release checklists, test reports | QA and release | Ready (skeleton) | WS9 |
