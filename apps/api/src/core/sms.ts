import { schema } from '@paisaroll/db';
import { eq } from 'drizzle-orm';
import type { PhoneCipher } from './crypto';
import type { DbOrTx } from './db';
import type { AppEnv } from './env';

/**
 * Service SMS (not sign-in codes) through MSG91's flow API with DLT templates
 * (notifications.md §2.1). WS6's notifications module sends through `sendSms` (WS2 Q3 ruling).
 */
export type SmsTemplate = 'deletion_notice'; // N05

export interface SmsMessage {
  /** E.164, "+91" and 10 digits. */
  phone: string;
  template: SmsTemplate;
  /** The template's variables, by the names registered with MSG91. */
  vars: Record<string, string>;
}

export interface SmsSender {
  send(message: SmsMessage): Promise<void>;
}

export class SmsProviderError extends Error {
  override name = 'SmsProviderError';
}

/**
 * The provider has no key or no DLT template id for this message yet, so nothing was sent. The
 * message is inert, not failed: callers record it as skipped (N05 before its DLT template, Q3).
 */
export class SmsNotConfiguredError extends SmsProviderError {
  override name = 'SmsNotConfiguredError';
}

/** Records messages instead of sending them. Refuses to exist outside local and test. */
export class TestSmsSender implements SmsSender {
  readonly sent: SmsMessage[] = [];

  constructor(appEnv: AppEnv) {
    if (appEnv !== 'local' && appEnv !== 'test') {
      throw new Error(`The test SMS adapter is refused when APP_ENV is ${appEnv}`);
    }
  }

  async send(message: SmsMessage) {
    this.sent.push(message);
  }
}

const TIMEOUT_MS = 5000;

export interface SmsConfig {
  appEnv: AppEnv;
  providers: 'test' | 'live';
  msg91: { authKey: string | undefined; templates: Partial<Record<SmsTemplate, string>> };
}

export function createMsg91SmsSender(
  config: SmsConfig['msg91'],
  fetchFn: typeof fetch = fetch,
): SmsSender {
  return {
    async send({ phone, template, vars }) {
      const templateId = config.templates[template];
      if (!config.authKey || !templateId) throw new SmsNotConfiguredError('msg91: not configured');
      const res = await fetchFn('https://control.msg91.com/api/v5/flow', {
        method: 'POST',
        headers: {
          authkey: config.authKey,
          'content-type': 'application/json',
          accept: 'application/json',
        },
        body: JSON.stringify({
          template_id: templateId,
          short_url: '0',
          recipients: [{ ...vars, mobiles: phone.slice(1) }],
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      const body = (await res.json().catch(() => ({}))) as { type?: string };
      if (!res.ok || body.type === 'error') {
        throw new SmsProviderError(`msg91: status ${res.status}`);
      }
    },
  };
}

export function createSmsSender(config: SmsConfig, fetchFn: typeof fetch = fetch): SmsSender {
  return config.providers === 'test'
    ? new TestSmsSender(config.appEnv)
    : createMsg91SmsSender(config.msg91, fetchFn);
}

/**
 * Sends a service SMS to a user's number. Only `core` decrypts `phone_enc` (WS6 request a). An
 * erased account has no real number left, so it is refused.
 */
export async function sendSms(
  deps: { db: DbOrTx; phoneCipher: PhoneCipher; smsSender: SmsSender },
  input: { userId: string; template: SmsTemplate; vars: Record<string, string> },
) {
  const [user] = await deps.db
    .select({ phoneEnc: schema.users.phoneEnc, status: schema.users.status })
    .from(schema.users)
    .where(eq(schema.users.id, input.userId))
    .limit(1);
  if (!user || user.status === 'deleted') throw new SmsProviderError('sms: no number for user');
  await deps.smsSender.send({
    phone: deps.phoneCipher.decrypt(user.phoneEnc),
    template: input.template,
    vars: input.vars,
  });
}
