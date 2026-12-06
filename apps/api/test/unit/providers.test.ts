import { describe, expect, it } from 'vitest';
import {
  createMsg91Sender,
  createOtpSender,
  createWhatsAppSender,
  OtpProviderError,
  TestOtpSender,
} from '../../src/modules/auth/otp-sender';
import {
  createAttestationVerifier,
  TestAttestationVerifier,
} from '../../src/modules/devices/attestation';
import { judge, MAX_VERDICT_AGE_MS } from '../../src/modules/devices/play-integrity';
import { testConfig } from '../support/config';

interface Captured {
  url: string;
  init: RequestInit;
}

function fakeFetch(status: number, body: unknown, calls: Captured[]) {
  return (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    return new Response(JSON.stringify(body), { status });
  }) as typeof fetch;
}

const MSG = { phone: '+919876543210', code: '042137', channel: 'sms' as const };

describe('MSG91 SMS adapter', () => {
  it('sends the DLT template through the v5 flow API', async () => {
    const calls: Captured[] = [];
    const sender = createMsg91Sender(
      { authKey: 'auth-key', templateId: 'tmpl-1', appHash: 'AbCdEfGhIjK' },
      fakeFetch(200, { type: 'success', message: 'id' }, calls),
    );
    await sender.send(MSG);
    expect(calls[0]!.url).toBe('https://control.msg91.com/api/v5/flow');
    expect(calls[0]!.init.headers).toMatchObject({ authkey: 'auth-key' });
    expect(JSON.parse(calls[0]!.init.body as string)).toEqual({
      template_id: 'tmpl-1',
      short_url: '0',
      recipients: [
        { mobiles: '919876543210', VAR1: '042137', VAR2: 'AbCdEfGhIjK', VAR3: '042137' },
      ],
    });
  });

  it('treats an error reply or a missing key as a provider failure', async () => {
    const config = { authKey: 'k', templateId: 't', appHash: undefined };
    await expect(
      createMsg91Sender(config, fakeFetch(200, { type: 'error' }, [])).send(MSG),
    ).rejects.toBeInstanceOf(OtpProviderError);
    await expect(
      createMsg91Sender(config, fakeFetch(500, {}, [])).send(MSG),
    ).rejects.toBeInstanceOf(OtpProviderError);
    await expect(createMsg91Sender({ ...config, authKey: undefined }).send(MSG)).rejects.toThrow(
      /not configured/,
    );
  });
});

describe('WhatsApp adapter', () => {
  it('sends the authentication template with a copy-code button', async () => {
    const calls: Captured[] = [];
    const sender = createWhatsAppSender(
      { token: 'wa-token', phoneNumberId: '1234', templateName: 'paisaroll_otp' },
      fakeFetch(200, { messages: [{ id: 'wamid' }] }, calls),
    );
    await sender.send({ ...MSG, channel: 'whatsapp' });
    expect(calls[0]!.url).toMatch(/^https:\/\/graph\.facebook\.com\/v\d+\.\d+\/1234\/messages$/);
    expect(calls[0]!.init.headers).toMatchObject({ authorization: 'Bearer wa-token' });
    const body = JSON.parse(calls[0]!.init.body as string);
    expect(body).toMatchObject({
      messaging_product: 'whatsapp',
      to: '919876543210',
      type: 'template',
    });
    expect(body.template.name).toBe('paisaroll_otp');
    expect(body.template.components).toEqual([
      { type: 'body', parameters: [{ type: 'text', text: '042137' }] },
      {
        type: 'button',
        sub_type: 'url',
        index: '0',
        parameters: [{ type: 'text', text: '042137' }],
      },
    ]);
  });

  it('fails when not configured or refused', async () => {
    await expect(
      createWhatsAppSender({ token: undefined, phoneNumberId: '1', templateName: 't' }).send(MSG),
    ).rejects.toThrow(/not configured/);
    await expect(
      createWhatsAppSender(
        { token: 't', phoneNumberId: '1', templateName: 't' },
        fakeFetch(401, {}, []),
      ).send(MSG),
    ).rejects.toBeInstanceOf(OtpProviderError);
  });
});

describe('adapter selection', () => {
  it('uses the test adapters in test, live ones otherwise', () => {
    expect(createOtpSender(testConfig())).toBeInstanceOf(TestOtpSender);
    expect(createAttestationVerifier(testConfig())).toBeInstanceOf(TestAttestationVerifier);
    expect(createOtpSender(testConfig({ EXTERNAL_PROVIDERS: 'live' }))).not.toBeInstanceOf(
      TestOtpSender,
    );
  });

  it('routes WhatsApp sends to WhatsApp and SMS to MSG91', async () => {
    const calls: Captured[] = [];
    const sender = createOtpSender(
      testConfig({
        EXTERNAL_PROVIDERS: 'live',
        MSG91_AUTH_KEY: 'k',
        MSG91_TEMPLATE_ID: 't',
        WHATSAPP_TOKEN: 'w',
        WHATSAPP_PHONE_NUMBER_ID: '1',
        WHATSAPP_TEMPLATE_NAME: 'n',
      }),
      fakeFetch(200, {}, calls),
    );
    await sender.send(MSG);
    await sender.send({ ...MSG, channel: 'whatsapp' });
    expect(calls.map((c) => new URL(c.url).hostname)).toEqual([
      'control.msg91.com',
      'graph.facebook.com',
    ]);
  });

  it('fails an attestation from the other platform', async () => {
    const verifier = createAttestationVerifier(
      testConfig({ EXTERNAL_PROVIDERS: 'live' }),
      fakeFetch(500, {}, []),
    );
    expect(
      await verifier.verify({
        provider: 'play_integrity',
        token: 't',
        platform: 'ios',
        challenge: 'c',
      }),
    ).toBe('failed');
    expect(
      await verifier.verify({
        provider: 'app_attest',
        token: 't',
        platform: 'android',
        challenge: 'c',
      }),
    ).toBe('failed');
    // No Apple team id configured yet: App Attest can't be checked, so the device stays unverified.
    expect(
      await verifier.verify({
        provider: 'app_attest',
        token: 't',
        platform: 'ios',
        challenge: 'c',
      }),
    ).toBe('unverified');
  });
});

describe('Play Integrity verdicts', () => {
  const now = Date.parse('2026-12-06T04:30:00Z');
  const options = { packageName: 'com.paisaroll.app', acceptUnrecognizedApp: false };
  const good = {
    requestDetails: {
      requestPackageName: 'com.paisaroll.app',
      requestHash: 'otp-req-1',
      timestampMillis: String(now - 1000),
    },
    appIntegrity: { appRecognitionVerdict: 'PLAY_RECOGNIZED' },
    deviceIntegrity: { deviceRecognitionVerdict: ['MEETS_DEVICE_INTEGRITY'] },
  };

  it('passes a genuine app on a genuine device for this request', () => {
    expect(judge(good, 'otp-req-1', options, now)).toBe('passed');
  });

  it('fails on any mismatch', () => {
    expect(judge(good, 'otp-req-2', options, now)).toBe('failed');
    expect(
      judge(
        { ...good, requestDetails: { ...good.requestDetails, requestPackageName: 'com.other' } },
        'otp-req-1',
        options,
        now,
      ),
    ).toBe('failed');
    expect(
      judge(
        { ...good, deviceIntegrity: { deviceRecognitionVerdict: [] } },
        'otp-req-1',
        options,
        now,
      ),
    ).toBe('failed');
    expect(
      judge(
        { ...good, appIntegrity: { appRecognitionVerdict: 'UNEVALUATED' } },
        'otp-req-1',
        options,
        now,
      ),
    ).toBe('failed');
    expect(judge(undefined, 'otp-req-1', options, now)).toBe('failed');
  });

  it('accepts a verdict at most 2 minutes old', () => {
    const at = (age: number) => ({
      ...good,
      requestDetails: { ...good.requestDetails, timestampMillis: String(now - age) },
    });
    expect(judge(at(MAX_VERDICT_AGE_MS), 'otp-req-1', options, now)).toBe('passed');
    expect(judge(at(MAX_VERDICT_AGE_MS + 1), 'otp-req-1', options, now)).toBe('failed');
  });

  it('accepts builds not installed from Play only outside prod', () => {
    const sideloaded = { ...good, appIntegrity: { appRecognitionVerdict: 'UNRECOGNIZED_VERSION' } };
    expect(judge(sideloaded, 'otp-req-1', options, now)).toBe('failed');
    expect(judge(sideloaded, 'otp-req-1', { ...options, acceptUnrecognizedApp: true }, now)).toBe(
      'passed',
    );
  });
});
