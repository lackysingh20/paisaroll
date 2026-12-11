import type { ApiClient } from '@/core/api';

import { countFunnelStep, istDate } from './funnel';

describe('funnel counters', () => {
  it('uses the IST calendar date', () => {
    expect(istDate(new Date('2026-12-10T18:29:59Z'))).toBe('2026-12-10');
    expect(istDate(new Date('2026-12-10T18:30:00Z'))).toBe('2026-12-11');
  });

  it('sends the step and the IST date only', () => {
    const POST = jest.fn(() => Promise.resolve({}));
    countFunnelStep(
      { POST } as unknown as ApiClient,
      'quiz_started',
      new Date('2026-12-10T05:00:00Z'),
    );
    expect(POST).toHaveBeenCalledWith('/metrics/funnel', {
      body: { step: 'quiz_started', day: '2026-12-10' },
    });
  });

  it('never throws when offline', async () => {
    const POST = jest.fn(() => Promise.reject(new TypeError('Network request failed')));
    expect(() => countFunnelStep({ POST } as unknown as ApiClient, 'intro_viewed')).not.toThrow();
    await Promise.resolve();
  });
});
