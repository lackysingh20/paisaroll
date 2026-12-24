import type { Breadcrumb, ErrorEvent } from '@sentry/react-native';

import { scrubBreadcrumb, scrubEvent, scrubText, scrubUrl } from './scrub';

const USER = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';

describe('scrubText (owner, 2026-12-10: no name, number, amount or token)', () => {
  it.each([
    ['Sent OTP 482913 to 9876543210', 'Sent OTP [number] to [number]'],
    ['phone +91 98765 43210 failed', 'phone +91 [number] [number] failed'],
    ['mail asha.k@example.com bounced', 'mail [email] bounced'],
    ['spent ₹1,00,000 and ₹ 240.50 today', 'spent ₹[amount] and ₹[amount] today'],
    ['Authorization: Bearer abc.def-ghi', 'Authorization: Bearer [token]'],
    ['token eyJhbGciOi.eyJzdWIiOiIx.c2lnbmF0dXJl here', 'token [token] here'],
  ])('%s', (input, output) => {
    expect(scrubText(input)).toBe(output);
  });

  it('keeps ids (pseudonymous) and short codes such as HTTP statuses', () => {
    expect(scrubText(`entry ${USER} got HTTP 503`)).toBe(`entry ${USER} got HTTP 503`);
  });
});

describe('scrubUrl (route templates only)', () => {
  it.each([
    [
      `https://api.paisaroll.com/goals/${USER}/deposits?cursor=abc#x`,
      'https://api.paisaroll.com/goals/:id/deposits',
    ],
    [
      'https://api.paisaroll.com/cycles/2026-12-01/entries',
      'https://api.paisaroll.com/cycles/:value/entries',
    ],
    ['/entries?cursor=c1:20&limit=500', '/entries'],
    ['/profile/financial', '/profile/financial'],
  ])('%s', (input, output) => {
    expect(scrubUrl(input)).toBe(output);
  });
});

describe('scrubBreadcrumb', () => {
  it('drops console breadcrumbs in release builds only', () => {
    const crumb: Breadcrumb = { category: 'console', message: 'hello 9876543210' };
    expect(scrubBreadcrumb(crumb, { release: true })).toBeNull();
    expect(scrubBreadcrumb(crumb, { release: false })).toEqual({
      category: 'console',
      message: 'hello [number]',
    });
  });

  it('keeps the method, status and route template of HTTP breadcrumbs, nothing else', () => {
    const crumb: Breadcrumb = {
      type: 'http',
      category: 'fetch',
      level: 'info',
      timestamp: 1,
      data: {
        method: 'PUT',
        url: `https://api.paisaroll.com/consents/analytics?x=${USER}`,
        status_code: 200,
        request_body: '{"phone":"9876543210"}',
        response_body_size: 20,
      },
    };
    expect(scrubBreadcrumb(crumb, { release: true })).toEqual({
      type: 'http',
      category: 'fetch',
      level: 'info',
      timestamp: 1,
      data: {
        method: 'PUT',
        url: 'https://api.paisaroll.com/consents/analytics',
        status_code: 200,
      },
    });
  });

  it('keeps only the route templates of navigation breadcrumbs', () => {
    const crumb: Breadcrumb = {
      category: 'navigation',
      data: { from: `/goals/${USER}`, to: '/(tabs)/home', params: { note: 'rent for Asha' } },
    };
    expect(scrubBreadcrumb(crumb, { release: true })).toEqual({
      category: 'navigation',
      data: { from: '/goals/:id', to: '/(tabs)/home' },
    });
  });

  it('drops the data of any other breadcrumb (touch labels can hold amounts)', () => {
    const crumb: Breadcrumb = {
      category: 'touch',
      message: 'Touch event within element: Button',
      data: { path: [{ name: 'Button', label: '₹240 food' }] },
    };
    expect(scrubBreadcrumb(crumb, { release: true })).toEqual({
      category: 'touch',
      message: 'Touch event within element: Button',
    });
  });
});

describe('scrubEvent', () => {
  const event = (): ErrorEvent => ({
    type: undefined,
    message: 'save failed for 9876543210',
    user: { id: USER, email: 'asha@example.com', ip_address: '10.0.0.1', username: 'Asha' },
    request: {
      url: `https://api.paisaroll.com/goals/${USER}?q=1`,
      method: 'POST',
      data: { name: 'Asha' },
      headers: { Authorization: 'Bearer x' },
      cookies: { s: '1' },
      query_string: 'q=1',
    },
    exception: { values: [{ type: 'ApiError', value: 'amount ₹2,400 rejected' }] },
    breadcrumbs: [
      { category: 'console', message: 'debug' },
      { category: 'navigation', data: { to: '/home' } },
    ],
    extra: { body: { note: 'rent' } },
    tags: { screen: 'P-Entry', detail: 'user 9876543210' },
    contexts: { device: { name: "Asha's Pixel", model: 'Pixel 8' } },
    server_name: "Asha's Pixel",
  });

  it('keeps only the internal user id, and no IP', () => {
    expect(scrubEvent(event()).user).toEqual({ id: USER });
  });

  it('has no user at all before sign-in (owner, 2026-12-10)', () => {
    expect(scrubEvent({ ...event(), user: { ip_address: '{{auto}}' } }).user).toBeUndefined();
  });

  it('strips request bodies, headers, cookies and query strings', () => {
    expect(scrubEvent(event()).request).toEqual({
      url: 'https://api.paisaroll.com/goals/:id',
      method: 'POST',
    });
  });

  it('scrubs messages, exception values, tags and breadcrumbs; drops extras and the device name', () => {
    const scrubbed = scrubEvent(event());
    expect(scrubbed.message).toBe('save failed for [number]');
    expect(scrubbed.exception?.values?.[0]?.value).toBe('amount ₹[amount] rejected');
    expect(scrubbed.tags).toEqual({ screen: 'P-Entry', detail: 'user [number]' });
    expect(scrubbed.breadcrumbs).toEqual([{ category: 'navigation', data: { to: '/home' } }]);
    expect(scrubbed.extra).toBeUndefined();
    expect(scrubbed.server_name).toBeUndefined();
    expect(scrubbed.contexts?.device).toEqual({ model: 'Pixel 8' });
  });

  it('drops the install ids the native SDKs put in the device and app contexts', () => {
    const scrubbed = scrubEvent({
      ...event(),
      contexts: {
        device: { id: 'c0ffee00c0ffee00c0ffee00c0ffee00', model: 'Pixel 8' },
        app: { device_app_hash: 'c0ffee00', app_version: '1.0.0' },
      },
    });
    expect(scrubbed.contexts).toEqual({
      device: { model: 'Pixel 8' },
      app: { app_version: '1.0.0' },
    });
  });

  it('drops a tag named like a field the api never logs, and keeps the outcome code', () => {
    const scrubbed = scrubEvent({
      ...event(),
      tags: { code: 'http_500', email: 'x', goalName: 'Goa trip', salaryPaise: 1 },
    });
    expect(scrubbed.tags).toEqual({ code: 'http_500' });
  });

  it('keeps only the contexts Sentry fills in itself, without the fields the api never logs', () => {
    const scrubbed = scrubEvent({
      ...event(),
      contexts: {
        os: { name: 'Android', version: '16' },
        device: { model: 'Pixel 8', note: 'rent' },
        member: { goals: [{ name: 'Goa trip' }] },
      },
    });
    expect(scrubbed.contexts).toEqual({
      os: { name: 'Android', version: '16' },
      device: { model: 'Pixel 8' },
    });
  });

  it('drops what an error carries besides its type, text and stack, and masks the screen path', () => {
    const scrubbed = scrubEvent({
      ...event(),
      transaction: `/goals/${USER}`,
      exception: {
        values: [
          {
            type: 'ApiError',
            value: 'failed',
            mechanism: { type: 'generic', handled: true, data: { note: 'rent' } },
          },
        ],
      },
    });
    expect(scrubbed.transaction).toBe('/goals/:id');
    expect(scrubbed.exception?.values?.[0]?.mechanism).toEqual({ type: 'generic', handled: true });
  });
});
