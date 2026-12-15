# Third-party notices

## andrej-karpathy-skills

Sections 1–4 of [`CLAUDE.md`](CLAUDE.md) ("Think Before Coding", "Simplicity First", "Surgical Changes" and "Goal-Driven Execution") are reproduced from [multica-ai/andrej-karpathy-skills](https://github.com/multica-ai/andrej-karpathy-skills). That project's README states its licence as MIT and names no copyright holder. The MIT permission notice follows.

> Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## googleapis/conformance-tests

[`apps/api/test/fixtures/gcs-v4-signatures.json`](apps/api/test/fixtures/gcs-v4-signatures.json) holds 7 test cases (the path-style Cloud Storage V4 signing cases without extra headers) from [googleapis/conformance-tests](https://github.com/googleapis/conformance-tests), file `storage/v1/v4_signatures.json`. Copyright Google LLC, licensed under the [Apache License, Version 2.0](https://www.apache.org/licenses/LICENSE-2.0). The cases are unchanged apart from dropping the `scheme` field (always `https`), and the repository's dummy signing key is not copied. The fixture records its source and licence in its own header. It is test data for the api's signed-URL code (ADR 0202).
