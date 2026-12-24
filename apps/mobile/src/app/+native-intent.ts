import { pathForLink } from '@/core/links/incoming';

/**
 * Expo Router calls this for every link the phone hands the app. A dropped link moves nothing in an
 * open app; one that launched the app opens it as its icon does.
 */
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  return pathForLink(path) ?? (initial ? '/' : null);
}
