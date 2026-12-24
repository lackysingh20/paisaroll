/**
 * Lane R batch 3, consents §5 ("The API's job"): it rejects a grant against an old MAJOR version,
 * and a MINOR bump (wording, typos) needs no re-consent. Withdrawals never reach this check.
 * Maps to docs/qa/conformance/consent-privacy.md.
 */
import { describe, expect, it } from 'vitest';
import { checkGrantVersions } from '../../src/modules/consents/consent-service';
import { AppError } from '../../src/core/errors';

const check = (documentVersion: string, live: string) => () =>
  checkGrantVersions([{ type: 'marketing', documentVersion }], { marketing: live }, 409);

describe('consent grant versions (consents §5)', () => {
  it('accepts the live version', () => {
    expect(check('1.1', '1.1')).not.toThrow();
  });

  it('accepts an earlier MINOR of the live MAJOR: a MINOR bump needs no re-consent', () => {
    expect(check('1.0', '1.1')).not.toThrow();
    expect(check('2.3', '2.10')).not.toThrow();
  });

  it('refuses an old MAJOR, a newer version than the live one, and a different MAJOR', () => {
    const cases: [string, string][] = [
      ['1.4', '2.0'],
      ['1.2', '1.1'],
      ['3.0', '2.0'],
    ];
    for (const [sent, live] of cases)
      expect(check(sent, live), `${sent} vs ${live}`).toThrow(AppError);
  });

  it('versions not in MAJOR.MINOR form still need an exact match', () => {
    expect(check('2026-12-01', '2026-12-01')).not.toThrow();
    expect(check('2025-01-01', '2026-12-01')).toThrow(AppError);
  });
});
