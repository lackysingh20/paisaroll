# ADR 0309: Product analytics SDK: posthog-react-native

- **Status:** Accepted
- **Workstream:** WS3

**Decision:** Product analytics (ADR 0011) uses PostHog's own SDK, **`posthog-react-native`** (`^4.90.1`, published 2026-12-02). It is created only for a signed-in user who allowed the `analytics` consent, with the user UUID as its only identity (owner, 2026-12-10). It points at PostHog Cloud EU, with autocapture, lifecycle events, session replay, surveys, error capture, feature flags, remote config and GeoIP off. Its queue lives in its own MMKV store, so it needs none of its optional storage packages. Events are checked against the catalogue generated from `docs/product/events.md` (`scripts/events-catalogue.mjs`). A guard refuses any property that could hold personal data or an exact amount.
