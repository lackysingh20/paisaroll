import { describe, expect, it } from 'vitest';
import { readApiConfig, readJobsConfig } from '../../src/core/env';
import { createMsg91SmsSender, createSmsSender, TestSmsSender } from '../../src/core/sms';
import { TEST_ENV } from '../support/config';

function fakeFetch(res: () => Response) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fn = (async (input: string | URL | Request, init: RequestInit = {}) => {
    calls.push({ url: String(input), init });
    return res();
  }) as typeof fetch;
  return { fn, calls };
}

describe('service SMS on MSG91', () => {
  const config = { authKey: 'key', templates: { deletion_notice: 'tpl-n05' } };

  it('sends the template with its variables to the number without "+"', async () => {
    const f = fakeFetch(() => Response.json({ type: 'success' }));
    await createMsg91SmsSender(config, f.fn).send({
      phone: '+919876543210',
      template: 'deletion_notice',
      vars: { date: '5 Jan 2027' },
    });
    expect(f.calls[0]!.url).toBe('https://control.msg91.com/api/v5/flow');
    expect((f.calls[0]!.init.headers as Record<string, string>).authkey).toBe('key');
    expect(JSON.parse(String(f.calls[0]!.init.body))).toEqual({
      template_id: 'tpl-n05',
      short_url: '0',
      recipients: [{ date: '5 Jan 2027', mobiles: '919876543210' }],
    });
  });

  it('refuses without a key or template, and reports a failure by status only', async () => {
    const f = fakeFetch(() => Response.json({ type: 'success' }));
    const msg = { phone: '+919876543210', template: 'deletion_notice' as const, vars: {} };
    await expect(
      createMsg91SmsSender({ authKey: undefined, templates: config.templates }, f.fn).send(msg),
    ).rejects.toThrow('msg91: not configured');
    await expect(
      createMsg91SmsSender({ authKey: 'key', templates: {} }, f.fn).send(msg),
    ).rejects.toThrow('msg91: not configured');
    expect(f.calls).toEqual([]);

    const failed = fakeFetch(() => Response.json({ type: 'error', message: '919876543210' }));
    await expect(createMsg91SmsSender(config, failed.fn).send(msg)).rejects.toThrow(
      /^msg91: status 200$/,
    );
  });

  it('uses the test adapter only in local and test', () => {
    expect(() => new TestSmsSender('prod')).toThrow(/refused/);
    expect(createSmsSender(readApiConfig(TEST_ENV).sms)).toBeInstanceOf(TestSmsSender);
  });
});

describe('jobs config for SMS', () => {
  const jobsEnv = {
    APP_ENV: 'prod',
    PHONE_HMAC_KEY: TEST_ENV.PHONE_HMAC_KEY,
    PHONE_ENCRYPTION_KEY: TEST_ENV.PHONE_ENCRYPTION_KEY,
  };

  it('is live in prod, with the N05 template', () => {
    const config = readJobsConfig({ ...jobsEnv, MSG91_AUTH_KEY: 'k', MSG91_TEMPLATE_N05: 't' });
    expect(config.sms).toEqual({
      appEnv: 'prod',
      providers: 'live',
      msg91: { authKey: 'k', templates: { deletion_notice: 't' } },
    });
  });

  it('refuses test adapters in prod', () => {
    expect(() => readJobsConfig({ ...jobsEnv, EXTERNAL_PROVIDERS: 'test' })).toThrow(
      /test adapters are refused when APP_ENV is prod/,
    );
  });
});
