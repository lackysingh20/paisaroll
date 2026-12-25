/**
 * `POST /statements` (PRD §6.13): the one request the typed client can't send, because its fetch
 * sends bodies as text. This sends the picked PDF as a real multipart form with Expo's fetch and an
 * expo-file-system `File` (ADR 0800), with the same bearer token, and allows for the parser's 30 s
 * target. The cached copy of the file is deleted once it has been read. After a refusal it stays, so a
 * mistyped password can be put right without choosing the file again (owner, question 18); the screen
 * deletes it when it closes (`picked-copies.ts`).
 */
import { File } from 'expo-file-system';

import { API_BASE_URL, ApiError, toApiError, type StoredSession } from '@/core/api';
import type { TransportError } from '@/core/api/errors';
import { wholeAnswer } from '@/core/api/whole-answer';

import type { StatementPreview } from './preview';

/**
 * Upload plus parsing (target ≤ 30 s, PRD §3.4). The api waits up to 60 s for a busy parser, and
 * 10 MB takes about 16 s to send at 5 Mbit/s.
 */
export const UPLOAD_TIMEOUT_MS = 90_000;

export interface PickedPdf {
  uri: string;
  name: string;
}

export interface UploadInput {
  file: PickedPdf;
  /** Sent only when given; never saved or logged. */
  password?: string;
  /** The statement tick's notice version (consents §4.5), from /config. */
  consentDocumentVersion: string;
}

export async function uploadStatement(
  ensureFresh: () => Promise<StoredSession | null>,
  input: UploadInput,
  baseUrl = API_BASE_URL,
): Promise<StatementPreview> {
  const session = await ensureFresh();
  if (!session) throw new ApiError(401, 'unauthorized', '');
  const file = new File(input.file.uri);
  const form = new FormData();
  // Expo's FormData keeps object parts as given; its fetch sends `bytes()` with `name` and `type` in
  // the part's headers (expo/build/winter/fetch/convertFormData).
  const part = { name: input.file.name, type: 'application/pdf', bytes: () => file.bytes() };
  form.append('file', part as unknown as Blob);
  if (input.password) form.append('password', input.password);
  form.append('consentDocumentVersion', input.consentDocumentVersion);
  form.append('locale', 'en');

  let response: Response;
  try {
    response = await wholeAnswer(
      (signal) =>
        globalThis.fetch(`${baseUrl}/statements`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${session.accessToken}` },
          body: form,
          signal,
        }),
      UPLOAD_TIMEOUT_MS,
    );
  } catch (error) {
    // `wholeAnswer` throws nothing else.
    const { kind, cause } = error as TransportError;
    throw new ApiError(0, kind, '', undefined, cause);
  }
  const body: unknown = await response.json().catch(() => undefined);
  if (!response.ok) throw toApiError(response.status, body);
  try {
    file.delete();
  } catch {
    // Already gone, or never copied: nothing to delete.
  }
  return body as StatementPreview;
}
