import { requireOptionalNativeModule, type EventSubscription } from 'expo';
import { Platform } from 'react-native';

interface SmsRetrieverNative {
  start(): Promise<void>;
  stop(): void;
  getAppHash(): string | null;
  addListener(event: 'onSms', listener: (event: { message: string }) => void): EventSubscription;
}

const native =
  Platform.OS === 'android'
    ? requireOptionalNativeModule<SmsRetrieverNative>('SmsRetriever')
    : null;

/** The 6-digit code in our sign-in SMS (the first standalone run of exactly six digits). */
export function extractOtp(message: string): string | null {
  return /(?:^|\D)(\d{6})(?!\d)/.exec(message)?.[1] ?? null;
}

/**
 * Android only: waits up to 5 minutes for the sign-in SMS and passes its code to `onCode`.
 * Elsewhere (iOS uses `oneTimeCode` autofill) it does nothing. Returns a cleanup function.
 */
export function listenForOtp(onCode: (code: string) => void): () => void {
  if (!native) return () => undefined;
  const subscription = native.addListener('onSms', ({ message }) => {
    const code = extractOtp(message);
    if (code) onCode(code);
  });
  native.start().catch(() => undefined); // Typing the code still works if Play services is missing.
  return () => {
    subscription.remove();
    native.stop();
  };
}

/** For setting up the server's SMS template in development. Null when unavailable. */
export function getAppHash(): string | null {
  return native?.getAppHash() ?? null;
}
