import { describe, expect, it } from 'vitest';
import { offlineApp } from '../support/config';

describe('RevenueCat webhook before the secret exists (D14)', () => {
  it('refuses every call, whatever the Authorization header says', async () => {
    for (const authorization of ['', 'UNSET', 'Bearer anything']) {
      const res = await offlineApp().request('/webhooks/revenuecat', {
        method: 'POST',
        headers: { authorization, 'content-type': 'application/json' },
        body: JSON.stringify({ event: { id: 'evt-1' } }),
      });
      expect(res.status).toBe(401);
    }
  });
});
