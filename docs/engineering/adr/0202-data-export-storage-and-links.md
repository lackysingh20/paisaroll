# ADR 0202: Data export storage and download links

- **Status:** Proposed (WS2, 2026-12-14). The format and transport follow the owner's Q2 ruling of 2026-12-10.
- **Workstream:** WS2

**Context.** `POST /privacy/export` must produce the user's data within 72 hours, downloadable in the app for 7 days through a short-lived link (retention.md §8; dpdp.md D17). The `exports` bucket is WS4's Terraform (request W3) and doesn't exist yet. The Q2 ruling chose one JSON file in that bucket and a V4 signed URL signed with IAM `signBlob`, with no new dependency.

## Decision

| Part | What |
|---|---|
| File | One JSON document, `paisaroll-data.json`, built by `modules/privacy/export-document.ts`. Every field is picked by name; whole rows are never copied. Amounts stay in integer paise, with a note in the file. Retention §8 still proposes a ZIP with `entries.csv`; the ruling replaces that (docs request D4) |
| Never in it | `assessments.internal` and any score-like key (product rule 1; dpdp.md L7). Also left out, with the reason written in the file: sign-in session token hashes, sync receipts, the audit log |
| Build | The hourly `privacy-requests` job, after erasure: delete files past their window (or whose account was erased), then build each queued export in one transaction (`SKIP LOCKED`, upload, mark `ready`). A failure stays `queued` and is retried; the run exits non-zero |
| Storage | The `ExportStore` port (`core/storage.ts`): `put`, `delete`, `signedUrl`. The live adapter calls the Cloud Storage JSON API with `fetch`, using the metadata server's token. Tests use an in-memory fake |
| Link | A V4 signed `GET` URL, path style, `host` the only signed header, with `response-content-disposition` naming the file. It is signed with IAM Credentials `signBlob` as the api's own service account, so there is no key file. A fresh link is made on every `GET /privacy/export/{id}` and never stored. It lasts 15 minutes (**Proposed**), and never past the file's expiry |
| Periods | `export.ready_hours` (72) and `export.download_days` (7) from the live config, falling back to `PRIVACY_POLICY` (retention.md §1 rule 6) |
| One at a time | A request while one is queued, or ready and in its window, returns that one with `202` (**Proposed**, PQ-50). The contract's `409` is unused (contract request C6) |
| No bucket | `EXPORTS_BUCKET` is optional. Without it, requests queue, and the job logs `exports_not_configured` and exits non-zero |

The signer is checked against Google's V4 conformance cases (`googleapis/conformance-tests`, Apache-2.0): the path-style cases without extra headers, in `apps/api/test/fixtures/gcs-v4-signatures.json`. The canonical request, the string to sign and the unsigned URL match byte for byte. The dummy private key is not copied, so CI's secret scan stays clean; the hex signature step is tested with a key made at test time.

**For WS4 (W3, updated):** the jobs service account also needs `storage.objects.delete` on the bucket, and both api and jobs need `EXPORTS_BUCKET`. The api service account needs `roles/iam.serviceAccountTokenCreator` on itself for `signBlob`.

**Alternatives not taken:**
- `@google-cloud/storage`: a new dependency for three calls.
- A stored signing key: a long-lived secret to protect and rotate.
- Signing the link once at build time: the link would outlive its 15 minutes in the database.
