/**
 * The app waits longer than the api does (parser.ts: 60 s), with room to send 10 MB first, so the
 * member gets the api's answer and not a time-out of the phone's own.
 */
import { uploadStatement } from './data/upload';

jest.mock('expo-file-system', () => ({
  File: class {
    bytes = async () => new Uint8Array();
    delete = () => undefined;
  },
}));

// Expo's runtime patches Node's FormData to push onto React Native's `_parts`, which Node's has not.
const RealFormData = globalThis.FormData;
beforeEach(() => {
  globalThis.FormData = class {
    append() {}
  } as unknown as typeof FormData;
});
afterEach(() => {
  globalThis.FormData = RealFormData;
  jest.useRealTimers();
  jest.restoreAllMocks();
});

it('waits 90 seconds for the answer', async () => {
  jest.useFakeTimers();
  jest.spyOn(globalThis, 'fetch').mockImplementation(
    (_url, init) =>
      new Promise((_resolve, reject) => {
        init!.signal!.addEventListener('abort', () => reject(new Error('aborted')));
      }),
  );
  let code: string | null = null;
  const upload = uploadStatement(async () => ({ accessToken: 'a' }) as never, {
    file: { uri: 'file:///cache/s.pdf', name: 's.pdf' },
    consentDocumentVersion: '1.0',
  }).catch((e: { code: string }) => {
    code = e.code;
  });
  await jest.advanceTimersByTimeAsync(89_000);
  expect(code).toBeNull();
  await jest.advanceTimersByTimeAsync(2_000);
  await upload;
  expect(code).toBe('timeout');
});
