import { createHash } from 'node:crypto';
import { CLOUD_PLATFORM_SCOPE, metadataAccessToken, metadataServiceAccountEmail } from './gcp';

/**
 * Where data export files live (retention.md §8; WS2 Q2 ruling): the private `exports` bucket,
 * reached through the Cloud Storage JSON API, downloaded through a V4 signed URL that IAM
 * `signBlob` signs. Behind a port so tests use a fake and nothing waits on the bucket (WS4 W3).
 */
export interface ExportStore {
  /** Writes the object, replacing one with the same name (a retried job run). */
  put(name: string, body: string): Promise<void>;
  /** Deletes the object. One that is already gone counts as deleted. */
  delete(name: string): Promise<void>;
  /** A link that downloads the object as `downloadName` until `at` + `expiresInSeconds`. */
  signedUrl(
    name: string,
    options: { at: Date; expiresInSeconds: number; downloadName: string },
  ): Promise<string>;
}

const STORAGE_HOST = 'storage.googleapis.com';
const TIMEOUT_MS = 30_000;

/** RFC 3986 unreserved characters stay; everything else is percent-encoded in UTF-8. */
function encodeRfc3986(value: string) {
  return encodeURIComponent(value).replace(
    /[!'()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

const compactTime = (at: Date) =>
  at
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');

export interface V4Request {
  method: string;
  bucket: string;
  object: string;
  serviceAccount: string;
  at: Date;
  expiresInSeconds: number;
  query?: Record<string, string>;
}

/**
 * The parts of a V4 signed URL before signing (cloud.google.com/storage/docs/access-control/
 * signing-urls-manually): path style, `host` the only signed header, payload unsigned.
 */
export function v4SigningParts(req: V4Request) {
  const timestamp = compactTime(req.at);
  const scope = `${timestamp.slice(0, 8)}/auto/storage/goog4_request`;
  const path = `/${req.bucket}/${req.object.split('/').map(encodeRfc3986).join('/')}`;
  const params: Record<string, string> = {
    ...req.query,
    'X-Goog-Algorithm': 'GOOG4-RSA-SHA256',
    'X-Goog-Credential': `${req.serviceAccount}/${scope}`,
    'X-Goog-Date': timestamp,
    'X-Goog-Expires': String(req.expiresInSeconds),
    'X-Goog-SignedHeaders': 'host',
  };
  const query = Object.entries(params)
    .map(([k, v]) => [encodeRfc3986(k), encodeRfc3986(v)] as const)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join('&');
  const canonicalRequest = [
    req.method,
    path,
    query,
    `host:${STORAGE_HOST}\n`,
    'host',
    'UNSIGNED-PAYLOAD',
  ].join('\n');
  const stringToSign = [
    'GOOG4-RSA-SHA256',
    timestamp,
    scope,
    createHash('sha256').update(canonicalRequest).digest('hex'),
  ].join('\n');
  return { canonicalRequest, stringToSign, unsignedUrl: `https://${STORAGE_HOST}${path}?${query}` };
}

/** RSA-SHA256 over the bytes with the service account's Google-held key (IAM `signBlob`). */
export type BlobSigner = (bytes: Buffer) => Promise<Buffer>;

export async function signV4Url(req: V4Request, sign: BlobSigner) {
  const { stringToSign, unsignedUrl } = v4SigningParts(req);
  const signature = await sign(Buffer.from(stringToSign, 'utf8'));
  return `${unsignedUrl}&X-Goog-Signature=${signature.toString('hex')}`;
}

/** The live adapter: credentials from the metadata server; `fetchFn` only, no client library. */
export function createGcsExportStore(options: {
  bucket: string;
  fetchFn?: typeof fetch;
}): ExportStore {
  const fetchFn = options.fetchFn ?? fetch;
  const token = metadataAccessToken(fetchFn, CLOUD_PLATFORM_SCOPE);
  const email = metadataServiceAccountEmail(fetchFn);
  const bucket = encodeURIComponent(options.bucket);

  async function call(url: string, init: RequestInit, okStatuses: number[] = []) {
    const res = await fetchFn(url, {
      ...init,
      headers: { ...init.headers, authorization: `Bearer ${await token()}` },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    // Status only: a Google error body could echo the object name.
    if (!res.ok && !okStatuses.includes(res.status)) {
      throw new Error(`cloud storage: status ${res.status}`);
    }
    return res;
  }

  const signBlob: BlobSigner = async (bytes) => {
    const account = await email();
    const res = await call(
      `https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/${encodeURIComponent(account)}:signBlob`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ payload: bytes.toString('base64') }),
      },
    );
    const body = (await res.json()) as { signedBlob: string };
    return Buffer.from(body.signedBlob, 'base64');
  };

  return {
    async put(name, body) {
      await call(
        `https://${STORAGE_HOST}/upload/storage/v1/b/${bucket}/o?uploadType=media&name=${encodeURIComponent(name)}`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json; charset=utf-8' },
          body,
        },
      );
    },
    async delete(name) {
      await call(
        `https://${STORAGE_HOST}/storage/v1/b/${bucket}/o/${encodeURIComponent(name)}`,
        { method: 'DELETE' },
        [404],
      );
    },
    async signedUrl(name, { at, expiresInSeconds, downloadName }) {
      return signV4Url(
        {
          method: 'GET',
          bucket: options.bucket,
          object: name,
          serviceAccount: await email(),
          at,
          expiresInSeconds,
          query: { 'response-content-disposition': `attachment; filename="${downloadName}"` },
        },
        signBlob,
      );
    },
  };
}
