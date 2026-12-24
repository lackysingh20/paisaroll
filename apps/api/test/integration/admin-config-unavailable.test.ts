/**
 * Orchestrator item 2 (contract statuses): with no live app_config, admin-api answers
 * 503 config_unavailable on GET and PUT /admin/config and on the support consent withdrawal, so the
 * contract declares it (it didn't).
 */
import { getAdminConfig, publishConfig, withdrawConsent } from '@paisaroll/contracts/admin';
import { schema } from '@paisaroll/db';
import { describe, expect, it } from 'vitest';
import { useAdminHarness } from '../support/admin-harness';
import { expectContract, REQUIRED_CONSENTS } from '../support/harness';

const h = useAdminHarness();
const REASON = 'Checking the config while it is being restored';

describe('admin-api with no live config', () => {
  it('answers 503 config_unavailable, as the contract declares', async () => {
    // Sign-up needs the config, so the member signs up first.
    const m = await h.signIn('+919876543210', { consents: REQUIRED_CONSENTS });
    await h.db.delete(schema.appConfig);
    const admin = await h.addStaff('admin');

    const get = await h.adminCall('GET', '/admin/config', { as: admin });
    expectContract(get, getAdminConfig, 503);
    expect(get.body.error.code).toBe('config_unavailable');

    const put = await h.adminCall('PUT', '/admin/config', {
      as: admin,
      body: {
        baseVersion: 1,
        flags: {},
        values: {},
        minSupportedAppVersion: { android: '1.0.0', ios: '1.0.0' },
        reason: REASON,
      },
    });
    expectContract(put, publishConfig, 503);
    expect(put.body.error.code).toBe('config_unavailable');

    // Analytics was never granted, so its document version comes from the (missing) config.
    const withdraw = await h.adminCall(
      'POST',
      `/admin/users/${m.user.id}/consents/analytics/withdraw`,
      { as: admin, body: { reason: REASON, ticketRef: 'WA-1' } },
    );
    expectContract(withdraw, withdrawConsent, 503);
    expect(withdraw.body.error.code).toBe('config_unavailable');
  });
});
