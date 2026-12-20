/**
 * FAQ articles. PROPOSED: bundled in the string table, so they work offline, until the app can read
 * `content` of kind `faq` (no app-facing route in the contract yet; request in the status file).
 */
import { youEn } from '../strings/en';

export type FaqId = keyof typeof youEn.faq;

export const FAQ_IDS = Object.keys(youEn.faq) as FaqId[];

export function isFaqId(value: string | undefined): value is FaqId {
  return !!value && (FAQ_IDS as string[]).includes(value);
}
