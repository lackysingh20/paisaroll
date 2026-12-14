import { createVerify, generateKeyPairSync, sign as rsaSign } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createGcsExportStore, signV4Url, v4SigningParts } from '../../src/core/storage';

interface Case {
  description: string;
  bucket: string;
  object: string;
  method: string;
  expiration: number;
  timestamp: string;
  queryParameters?: Record<string, string>;
  expectedUrl: string;
  expectedCanonicalRequest: string;
  expectedStringToSign: string;
}

const fixture = JSON.parse(
  readFileSync(new URL('../fixtures/gcs-v4-signatures.json', import.meta.url), 'utf8'),
) as { serviceAccount: string; cases: Case[] };

describe('V4 signed URL (Google conformance cases)', () => {
  it.each(fixture.cases.map((c) => [c.description, c] as const))('%s', (_name, c) => {
    const parts = v4SigningParts({
      method: c.method,
      bucket: c.bucket,
      object: c.object,
      serviceAccount: fixture.serviceAccount,
      at: new Date(c.timestamp),
      expiresInSeconds: c.expiration,
      ...(c.queryParameters ? { query: c.queryParameters } : {}),
    });
    expect(parts.canonicalRequest).toBe(c.expectedCanonicalRequest);
    expect(parts.stringToSign).toBe(c.expectedStringToSign);
    // The signature needs the dummy key, which isn't copied; the rest of the URL must match.
    expect(parts.unsignedUrl).toBe(c.expectedUrl.replace(/&X-Goog-Signature=[0-9a-f]+$/, ''));
  });

  it('appends the signature of the string to sign, hex-encoded', async () => {
    const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const req = {
      method: 'GET',
      bucket: 'exports',
      object: 'abc.json',
      serviceAccount: 'run-api@p.iam.gserviceaccount.com',
      at: new Date('2026-12-06T04:30:00Z'),
      expiresInSeconds: 900,
    };
    const url = await signV4Url(req, async (bytes) => rsaSign('sha256', bytes, privateKey));
    const hex = new URL(url).searchParams.get('X-Goog-Signature')!;
    const ok = createVerify('sha256')
      .update(v4SigningParts(req).stringToSign)
      .verify(publicKey, Buffer.from(hex, 'hex'));
    expect(ok).toBe(true);
  });
});

describe('Cloud Storage export store', () => {
  const EMAIL = 'run-api@paisaroll-staging.iam.gserviceaccount.com';

  function fakeFetch(answers: Record<string, () => Response>) {
    const calls: { url: string; init: RequestInit }[] = [];
    const fn = (async (input: string | URL | Request, init: RequestInit = {}) => {
      const url = String(input);
      calls.push({ url, init });
      if (url.includes('/token?')) {
        return Response.json({ access_token: 'tkn', expires_in: 3600 });
      }
      if (url.endsWith('/email')) return new Response(EMAIL);
      const key = Object.keys(answers).find((k) => url.includes(k));
      return key ? answers[key]!() : new Response('{}', { status: 200 });
    }) as typeof fetch;
    return { fn, calls };
  }

  it('uploads the JSON with the service account token', async () => {
    const f = fakeFetch({});
    await createGcsExportStore({ bucket: 'pr-exports', fetchFn: f.fn }).put('id 1.json', '{"a":1}');
    const upload = f.calls.find((c) => c.url.includes('/upload/'))!;
    expect(upload.url).toBe(
      'https://storage.googleapis.com/upload/storage/v1/b/pr-exports/o?uploadType=media&name=id%201.json',
    );
    expect(upload.init.method).toBe('POST');
    expect(upload.init.body).toBe('{"a":1}');
    expect((upload.init.headers as Record<string, string>).authorization).toBe('Bearer tkn');
    expect(f.calls.find((c) => c.url.includes('/token?'))!.url).toContain(
      encodeURIComponent('https://www.googleapis.com/auth/cloud-platform'),
    );
  });

  it('treats a missing object as deleted, and fails on other errors with the status only', async () => {
    const gone = fakeFetch({ '/o/x.json': () => new Response('nope', { status: 404 }) });
    await expect(
      createGcsExportStore({ bucket: 'b', fetchFn: gone.fn }).delete('x.json'),
    ).resolves.toBeUndefined();
    expect(gone.calls.at(-1)!.init.method).toBe('DELETE');

    const broken = fakeFetch({ '/o/x.json': () => new Response('x.json secret', { status: 500 }) });
    await expect(
      createGcsExportStore({ bucket: 'b', fetchFn: broken.fn }).delete('x.json'),
    ).rejects.toThrow(/^cloud storage: status 500$/);
  });

  it('signs the download link through IAM signBlob as its own service account', async () => {
    const f = fakeFetch({
      ':signBlob': () =>
        Response.json({ keyId: 'k', signedBlob: Buffer.from([1, 2, 255]).toString('base64') }),
    });
    const url = await createGcsExportStore({ bucket: 'pr-exports', fetchFn: f.fn }).signedUrl(
      'abc.json',
      {
        at: new Date('2026-12-06T04:30:00Z'),
        expiresInSeconds: 900,
        downloadName: 'paisaroll-data.json',
      },
    );
    const sign = f.calls.find((c) => c.url.includes(':signBlob'))!;
    expect(sign.url).toBe(
      `https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/${encodeURIComponent(EMAIL)}:signBlob`,
    );
    const payload = Buffer.from(JSON.parse(String(sign.init.body)).payload, 'base64').toString();
    expect(payload).toMatch(
      /^GOOG4-RSA-SHA256\n20261206T043000Z\n20261206\/auto\/storage\/goog4_request\n[0-9a-f]{64}$/,
    );
    const parsed = new URL(url);
    expect(parsed.origin + parsed.pathname).toBe(
      'https://storage.googleapis.com/pr-exports/abc.json',
    );
    expect(parsed.searchParams.get('X-Goog-Signature')).toBe('0102ff');
    expect(parsed.searchParams.get('X-Goog-Expires')).toBe('900');
    expect(parsed.searchParams.get('X-Goog-Credential')).toBe(
      `${EMAIL}/20261206/auto/storage/goog4_request`,
    );
    expect(parsed.searchParams.get('response-content-disposition')).toBe(
      'attachment; filename="paisaroll-data.json"',
    );
  });
});
