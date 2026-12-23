/* global __ENV */
/**
 * Target and safety checks for every scenario (ADR 0901). `BASE_URL` is required, and production
 * is refused: a load test must never reach real users.
 */
import exec from 'k6/execution';

const PROD = /(^|\.)paisaroll\.com$/i;
const STAGING = /^api\.staging\./i;

export function baseUrl() {
  const url = __ENV.BASE_URL;
  if (!url) exec.test.abort('Set BASE_URL, e.g. BASE_URL=http://localhost:8787');
  // k6 has no URL global.
  const host = (/^https?:\/\/([^/:]+)/i.exec(url) ?? [])[1];
  if (!host) exec.test.abort(`BASE_URL must start with http:// or https://, got ${url}`);
  if (PROD.test(host) && !STAGING.test(host))
    exec.test.abort(`Refusing a production host: ${host}`);
  return url.replace(/\/$/, '');
}

export const isLocal = (url) => /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(url);

/** Each virtual user's own synthetic install id (a v4-shaped UUID; no real device). */
export function installId(n) {
  const hex = n.toString(16).padStart(12, '0');
  return `00000000-0000-4000-8000-${hex}`;
}

/** A random v4-shaped UUID for a synthetic entry or event. */
export function uuid() {
  return 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () =>
    Math.floor(Math.random() * 16).toString(16),
  );
}
