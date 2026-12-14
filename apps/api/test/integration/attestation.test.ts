import { schema } from '@paisaroll/db';
import { describe, expect, it } from 'vitest';
import { ATTESTATION_POLICY } from '../../src/core/policy';
import type {
  AttestationInput,
  AttestationResult,
  AttestationVerifier,
} from '../../src/modules/devices/attestation';
import { useHarness } from '../support/harness';

/** Plays a slow, broken or late provider, by token. */
class ScriptedVerifier implements AttestationVerifier {
  late: Promise<AttestationResult> | undefined;
  async verify({ token }: AttestationInput): Promise<AttestationResult> {
    if (token === 'throw') throw new Error('provider said +919876543210 was odd');
    if (token === 'late') {
      this.late = new Promise((resolve) =>
        setTimeout(() => resolve('passed'), ATTESTATION_POLICY.budgetMs + 300),
      );
      return this.late;
    }
    return 'passed';
  }
}

const verifier = new ScriptedVerifier();
const h = useHarness({ attestation: verifier });

describe('attestation after sign-in (time budget, never blocks)', () => {
  it('stops waiting at the budget, signs in, and drops the late answer', async () => {
    const started = performance.now();
    const me = await h.signIn('+919876543210', { attestation: 'late' });
    const waited = performance.now() - started;
    expect(me.tokens.accessToken).toBeTruthy();
    expect(waited).toBeGreaterThanOrEqual(ATTESTATION_POLICY.budgetMs - 50);
    expect(waited).toBeLessThan(ATTESTATION_POLICY.budgetMs + 250);
    await verifier.late;
    const [device] = await h.db.select().from(schema.devices);
    expect(device).toMatchObject({ attestation: 'unverified', attestedAt: null });
    expect(h.logs.lines.some((l) => l.includes('"code":"attestation_timeout"'))).toBe(true);
  }, 10_000);

  it('signs in when the provider throws, logging no message', async () => {
    const me = await h.signIn('+919876543210', { attestation: 'throw' });
    expect(me.tokens.accessToken).toBeTruthy();
    const [device] = await h.db.select().from(schema.devices);
    expect(device?.attestation).toBe('unverified');
    expect(h.logs.lines.join('\n')).not.toContain('9876543210');
  });

  it('stores a prompt answer', async () => {
    await h.signIn('+919876543210', { attestation: 'ok' });
    const [device] = await h.db.select().from(schema.devices);
    expect(device?.attestation).toBe('passed');
  });
});
