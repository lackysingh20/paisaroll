import { scrubText } from './telemetry/scrub';

/**
 * The app's only way to write to the phone's log, which other tools on a phone can read.
 *
 * - A release build writes nothing (security.md §7).
 * - The nightly's build (`EXPO_PUBLIC_APP_ENV=local`, made-up accounts only) writes the text as it
 *   is, because its log is how a failed run is read.
 * - A development build masks numbers, amounts, emails and tokens.
 *
 * Pass a code and short facts, never a caught error or its message: masking can't find a name.
 */
export function logWarning(...text: string[]): void {
  const nightly = process.env.EXPO_PUBLIC_APP_ENV === 'local';
  if (!nightly && !__DEV__) return;
  // eslint-disable-next-line no-console -- the one place the app may
  console.warn(...(nightly ? text : text.map(scrubText)));
}
