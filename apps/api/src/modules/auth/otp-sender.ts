import type { ApiConfig, AppEnv } from '../../core/env';

/**
 * How codes reach the user (SH-BRD §4.2; master plan §6 Auth row). One interface, three adapters:
 * MSG91 SMS, the WhatsApp authentication template, and a test adapter for local and test only.
 * The real accounts don't exist yet (D14); the live adapters follow the providers' published APIs.
 */
export type OtpChannel = 'sms' | 'whatsapp';

export interface OtpMessage {
  /** E.164, "+91" and 10 digits. */
  phone: string;
  code: string;
  channel: OtpChannel;
}

export interface OtpSender {
  send(message: OtpMessage): Promise<void>;
}

export class OtpProviderError extends Error {
  override name = 'OtpProviderError';
  readonly provider: string;

  constructor(provider: string, reason: string) {
    super(`${provider}: ${reason}`);
    this.provider = provider;
  }
}

/** Records messages instead of sending them. Refuses to exist outside local and test. */
export class TestOtpSender implements OtpSender {
  readonly sent: OtpMessage[] = [];
  private failures = 0;

  constructor(appEnv: AppEnv) {
    if (appEnv !== 'local' && appEnv !== 'test') {
      throw new Error(`The test OTP adapter is refused when APP_ENV is ${appEnv}`);
    }
  }

  async send(message: OtpMessage) {
    if (this.failures > 0) {
      this.failures--;
      throw new OtpProviderError('test', 'simulated failure');
    }
    this.sent.push(message);
  }

  /** The last code sent to a number, for tests and local development. */
  lastCodeFor(phone: string): string | undefined {
    return this.sent.findLast((m) => m.phone === phone)?.code;
  }

  failNext(times = 1) {
    this.failures = times;
  }
}

const TIMEOUT_MS = 5000;
type Fetch = typeof fetch;

/** MSG91 v5 flow API with a DLT template whose variables are the code, the Android hash, the code. */
export function createMsg91Sender(config: ApiConfig['msg91'], fetchFn: Fetch = fetch): OtpSender {
  return {
    async send({ phone, code }) {
      if (!config.authKey || !config.templateId) {
        throw new OtpProviderError('msg91', 'not configured');
      }
      const res = await fetchFn('https://control.msg91.com/api/v5/flow', {
        method: 'POST',
        headers: {
          authkey: config.authKey,
          'content-type': 'application/json',
          accept: 'application/json',
        },
        body: JSON.stringify({
          template_id: config.templateId,
          short_url: '0',
          recipients: [
            { mobiles: phone.slice(1), VAR1: code, VAR2: config.appHash ?? '', VAR3: code },
          ],
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      const body = (await res.json().catch(() => ({}))) as { type?: string };
      if (!res.ok || body.type === 'error') {
        throw new OtpProviderError('msg91', `status ${res.status}`);
      }
    },
  };
}

const GRAPH_API_VERSION = 'v23.0';

/** WhatsApp Cloud API authentication template with a copy-code button. */
export function createWhatsAppSender(
  config: ApiConfig['whatsapp'],
  fetchFn: Fetch = fetch,
): OtpSender {
  return {
    async send({ phone, code }) {
      if (!config.token || !config.phoneNumberId || !config.templateName) {
        throw new OtpProviderError('whatsapp', 'not configured');
      }
      const url = `https://graph.facebook.com/${GRAPH_API_VERSION}/${config.phoneNumberId}/messages`;
      const res = await fetchFn(url, {
        method: 'POST',
        headers: { authorization: `Bearer ${config.token}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: phone.slice(1),
          type: 'template',
          template: {
            name: config.templateName,
            language: { code: 'en' },
            components: [
              { type: 'body', parameters: [{ type: 'text', text: code }] },
              {
                type: 'button',
                sub_type: 'url',
                index: '0',
                parameters: [{ type: 'text', text: code }],
              },
            ],
          },
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) throw new OtpProviderError('whatsapp', `status ${res.status}`);
    },
  };
}

export function createOtpSender(config: ApiConfig, fetchFn: Fetch = fetch): OtpSender {
  if (config.providers === 'test') return new TestOtpSender(config.appEnv);
  const sms = createMsg91Sender(config.msg91, fetchFn);
  const whatsapp = createWhatsAppSender(config.whatsapp, fetchFn);
  return { send: (m) => (m.channel === 'whatsapp' ? whatsapp.send(m) : sms.send(m)) };
}
