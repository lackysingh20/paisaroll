import { z } from 'zod';

/**
 * Environment contract shared with infra/terraform (WS4: `db_env`, `common_env`, `tasks_env`,
 * `secret_env`). Secrets arrive as env vars from Secret Manager. Each entry file reads only what
 * it needs, once at start, and fails fast with the names (never the values) of what is wrong.
 */
const Port = z.coerce.number().int().min(1).max(65535).default(8080);

export function readPort(env: NodeJS.ProcessEnv = process.env) {
  return Port.parse(env.PORT);
}

const DbEnv = z
  .object({
    DB_HOST: z.string().min(1),
    DB_PORT: z.coerce.number().int().default(5432),
    DB_NAME: z.string().min(1),
    DB_USER: z.string().min(1),
    DB_PASSWORD: z.string().min(1),
    /** verify-full (ADR 0201): TLS, with the server certificate checked against DB_CA_CERT. */
    DB_SSL: z.enum(['disable', 'verify-full']).default('verify-full'),
    /** The instance's server CA (PEM). Public, not a secret. Required for verify-full. */
    DB_CA_CERT: z
      .string()
      .regex(/-----BEGIN CERTIFICATE-----/, 'must be a PEM certificate')
      .optional(),
    /** The name the server certificate must carry, when DB_HOST is an IP the certificate doesn't list. */
    DB_SSL_SERVERNAME: z.string().min(1).optional(),
    DB_POOL_MAX: z.coerce.number().int().min(1).max(50).default(5),
  })
  .refine((e) => e.DB_SSL === 'disable' || e.DB_CA_CERT !== undefined, {
    path: ['DB_CA_CERT'],
    message: 'required when DB_SSL is verify-full',
  });

/**
 * W-8 first-admin bootstrap (`dist/bootstrap-admin.js`): the admin's Google account email, from the
 * job's env or its secret. Never logged.
 */
export function readFirstAdminEmail(env: NodeJS.ProcessEnv = process.env): string {
  return parseEnv(z.object({ FIRST_ADMIN_EMAIL: z.email() }), env).FIRST_ADMIN_EMAIL;
}

export function readDbConfig(env: NodeJS.ProcessEnv = process.env) {
  const e = parseEnv(DbEnv, env);
  return {
    host: e.DB_HOST,
    port: e.DB_PORT,
    database: e.DB_NAME,
    user: e.DB_USER,
    password: e.DB_PASSWORD,
    max: e.DB_POOL_MAX,
    ssl:
      e.DB_SSL === 'disable'
        ? (false as const)
        : {
            ca: e.DB_CA_CERT!,
            rejectUnauthorized: true as const,
            ...(e.DB_SSL_SERVERNAME ? { servername: e.DB_SSL_SERVERNAME } : {}),
          },
  };
}

export const AppEnv = z.enum(['local', 'test', 'staging', 'prod']);
export type AppEnv = z.infer<typeof AppEnv>;

/** A generated key: WS4 writes 64 random alphanumerics. 32 characters is the floor we accept. */
const Key = z.string().min(32, 'must be at least 32 characters');

/** Third-party secrets start as the placeholder "UNSET" until the owner adds the real value (D14). */
const ThirdPartySecret = z
  .string()
  .optional()
  .transform((v) => (v === undefined || v === '' || v === 'UNSET' ? undefined : v));

const Optional = z
  .string()
  .optional()
  .transform((v) => (v === '' ? undefined : v));

const CommonEnv = z.object({
  APP_ENV: AppEnv,
  LOG_LEVEL: z.enum(['trace', 'debug', 'info', 'warn', 'error', 'fatal']).default('info'),
  GCP_PROJECT_ID: Optional,
  /** Cloud Run sets K_REVISION; it stands in for the build version in logs. */
  K_REVISION: Optional,
});

const ApiEnv = CommonEnv.extend({
  JWT_SIGNING_KEY: Key,
  /** The previous signing key during a rotation window (ADR 0200). WS4 maps it when rotating. */
  JWT_SIGNING_KEY_PREVIOUS: Key.optional(),
  PHONE_HMAC_KEY: Key,
  PHONE_ENCRYPTION_KEY: Key,
  /** The previous encryption key until `rekey-phones` has run (ADR 0201). Decrypts only. */
  PHONE_ENCRYPTION_KEY_PREVIOUS: Key.optional(),
  OTP_HMAC_KEY: Key,
  /** test | live. Default: test in local/test, live in staging/prod. "test" is refused in staging/prod. */
  EXTERNAL_PROVIDERS: z.enum(['test', 'live']).optional(),
  /**
   * Test numbers (testing.md §6, PROPOSED): comma-separated E.164 numbers that get OTP_TEST_CODE
   * instead of a random code, so end-to-end and load tests can sign in. Test adapters only.
   */
  OTP_TEST_NUMBERS: Optional,
  OTP_TEST_CODE: Optional,
  TEST_CLOCK_OFFSET_DAYS: Optional,
  MSG91_AUTH_KEY: ThirdPartySecret,
  MSG91_TEMPLATE_ID: Optional,
  /** DLT template for N05, the deletion notice (notifications.md §2.1). */
  MSG91_TEMPLATE_N05: Optional,
  /** Android SMS Retriever hash (11 characters) from the Play app-signing certificate. */
  SMS_APP_HASH: Optional,
  WHATSAPP_TOKEN: ThirdPartySecret,
  WHATSAPP_PHONE_NUMBER_ID: Optional,
  WHATSAPP_TEMPLATE_NAME: Optional,
  /** Apple developer team ID, for App Attest's app ID (TEAMID.com.paisaroll.app). */
  APPLE_TEAM_ID: Optional,
  SENTRY_DSN: ThirdPartySecret,
  REVENUECAT_WEBHOOK_SECRET: ThirdPartySecret,
  TASKS_LOCATION: Optional,
  TASKS_WORKER_URL: Optional,
  TASKS_INVOKER_SA: Optional,
  STATEMENT_PARSER_URL: Optional,
  /** The private data-export bucket (WS4 request W3). Unset: exports stay queued. */
  EXPORTS_BUCKET: Optional,
});

export class EnvError extends Error {
  override name = 'EnvError';
}

function parseEnv<T extends z.ZodType>(schema: T, env: NodeJS.ProcessEnv): z.infer<T> {
  const result = schema.safeParse(env);
  if (!result.success) {
    const problems = result.error.issues
      .map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`)
      .join('; ');
    throw new EnvError(`Invalid environment. ${problems}`);
  }
  return result.data;
}

/** Test adapters by default in local and test; refused in staging and prod. */
function providersFor(appEnv: AppEnv, requested: 'test' | 'live' | undefined) {
  const providers = requested ?? (appEnv === 'local' || appEnv === 'test' ? 'test' : 'live');
  if (providers === 'test' && (appEnv === 'staging' || appEnv === 'prod')) {
    throw new EnvError(
      `Invalid environment. EXTERNAL_PROVIDERS: test adapters are refused when APP_ENV is ${appEnv}`,
    );
  }
  return providers;
}

const INDIAN_NUMBER = /^\+91\d{10}$/;

/** The test numbers and their fixed code, or null. Refused unless the providers are test. */
function otpTestFor(
  providers: 'test' | 'live',
  numbers: string | undefined,
  code: string | undefined,
) {
  if (numbers === undefined && code === undefined) return null;
  const fail = (problem: string) => {
    throw new EnvError(`Invalid environment. ${problem}`);
  };
  if (providers !== 'test') {
    fail('OTP_TEST_NUMBERS and OTP_TEST_CODE: allowed only with test adapters');
  }
  if (numbers === undefined) fail('OTP_TEST_NUMBERS: required with OTP_TEST_CODE');
  if (code === undefined || !/^\d{6}$/.test(code)) {
    fail('OTP_TEST_CODE: required with OTP_TEST_NUMBERS, 6 digits');
  }
  const list = numbers!.split(',').map((n) => n.trim());
  if (!list.every((n) => INDIAN_NUMBER.test(n))) {
    fail('OTP_TEST_NUMBERS: each number must be +91 and 10 digits');
  }
  return { numbers: new Set(list), code: code! };
}

/** PROPOSED (WS9 for WS2): a year and a day is the furthest any journey needs to look ahead. */
const TEST_CLOCK_MAX_DAYS = 366;

/**
 * The test clock (journey-coverage.md, "What the backend needs"): whole days added to every time
 * the api or a job reads, so an end-to-end run can reach salary day or a missed day. Moving time
 * means restarting with a new value. Refused unless the providers are test, like the OTP numbers.
 */
function testClockFor(providers: 'test' | 'live', days: string | undefined): number | null {
  if (days === undefined) return null;
  const fail = (problem: string) => {
    throw new EnvError(`Invalid environment. TEST_CLOCK_OFFSET_DAYS: ${problem}`);
  };
  if (providers !== 'test') fail('allowed only with test adapters');
  if (!/^\d+$/.test(days) || Number(days) > TEST_CLOCK_MAX_DAYS) {
    fail(`whole days from 0 to ${TEST_CLOCK_MAX_DAYS}`);
  }
  return Number(days);
}

export function readApiConfig(env: NodeJS.ProcessEnv = process.env) {
  const e = parseEnv(ApiEnv, env);
  const providers = providersFor(e.APP_ENV, e.EXTERNAL_PROVIDERS);
  const otpTest = otpTestFor(providers, e.OTP_TEST_NUMBERS, e.OTP_TEST_CODE);
  return {
    appEnv: e.APP_ENV,
    testClockOffsetDays: testClockFor(providers, e.TEST_CLOCK_OFFSET_DAYS),
    logLevel: e.LOG_LEVEL,
    gcpProjectId: e.GCP_PROJECT_ID,
    version: e.K_REVISION,
    providers,
    otpTest,
    keys: {
      jwt: e.JWT_SIGNING_KEY,
      jwtPrevious: e.JWT_SIGNING_KEY_PREVIOUS,
      phoneHmac: e.PHONE_HMAC_KEY,
      phoneEncryption: e.PHONE_ENCRYPTION_KEY,
      phoneEncryptionPrevious: e.PHONE_ENCRYPTION_KEY_PREVIOUS,
      otpHmac: e.OTP_HMAC_KEY,
    },
    msg91: { authKey: e.MSG91_AUTH_KEY, templateId: e.MSG91_TEMPLATE_ID, appHash: e.SMS_APP_HASH },
    sms: {
      appEnv: e.APP_ENV,
      providers,
      msg91: { authKey: e.MSG91_AUTH_KEY, templates: { deletion_notice: e.MSG91_TEMPLATE_N05 } },
    },
    whatsapp: {
      token: e.WHATSAPP_TOKEN,
      phoneNumberId: e.WHATSAPP_PHONE_NUMBER_ID,
      templateName: e.WHATSAPP_TEMPLATE_NAME,
    },
    appleTeamId: e.APPLE_TEAM_ID,
    sentryDsn: e.SENTRY_DSN,
    revenuecatWebhookSecret: e.REVENUECAT_WEBHOOK_SECRET,
    tasks: {
      location: e.TASKS_LOCATION,
      workerUrl: e.TASKS_WORKER_URL,
      invokerServiceAccount: e.TASKS_INVOKER_SA,
    },
    statementParserUrl: e.STATEMENT_PARSER_URL,
    exportsBucket: e.EXPORTS_BUCKET,
  };
}

export type ApiConfig = ReturnType<typeof readApiConfig>;

/**
 * Scheduled jobs (WS4 `secret_env.jobs`): the common settings, the two phone keys, and MSG91 for
 * service SMS sent later by WS6's dispatcher (N05 in quiet hours). No JWT or OTP keys.
 */
const JobsEnv = CommonEnv.extend({
  PHONE_HMAC_KEY: Key,
  PHONE_ENCRYPTION_KEY: Key,
  PHONE_ENCRYPTION_KEY_PREVIOUS: Key.optional(),
  EXPORTS_BUCKET: Optional,
  EXTERNAL_PROVIDERS: z.enum(['test', 'live']).optional(),
  TEST_CLOCK_OFFSET_DAYS: Optional,
  MSG91_AUTH_KEY: ThirdPartySecret,
  MSG91_TEMPLATE_N05: Optional,
  SENTRY_DSN: ThirdPartySecret,
  /** Expo push with access-token security on (security.md §3): the dispatcher sends it. */
  EXPO_ACCESS_TOKEN: ThirdPartySecret,
  /** PostHog deletion at erasure (CL 107 E38): a personal API key with person:write. */
  POSTHOG_PERSONAL_API_KEY: ThirdPartySecret,
  POSTHOG_PROJECT_ID: Optional,
  /** PostHog Cloud EU by default (retention.md §4). */
  POSTHOG_HOST: Optional,
});

export function readJobsConfig(env: NodeJS.ProcessEnv = process.env) {
  const e = parseEnv(JobsEnv, env);
  const providers = providersFor(e.APP_ENV, e.EXTERNAL_PROVIDERS);
  return {
    appEnv: e.APP_ENV,
    testClockOffsetDays: testClockFor(providers, e.TEST_CLOCK_OFFSET_DAYS),
    logLevel: e.LOG_LEVEL,
    gcpProjectId: e.GCP_PROJECT_ID,
    version: e.K_REVISION,
    keys: {
      phoneHmac: e.PHONE_HMAC_KEY,
      phoneEncryption: e.PHONE_ENCRYPTION_KEY,
      phoneEncryptionPrevious: e.PHONE_ENCRYPTION_KEY_PREVIOUS,
    },
    exportsBucket: e.EXPORTS_BUCKET,
    sentryDsn: e.SENTRY_DSN,
    expoAccessToken: e.EXPO_ACCESS_TOKEN,
    posthog: {
      host: e.POSTHOG_HOST ?? 'https://eu.posthog.com',
      projectId: e.POSTHOG_PROJECT_ID,
      apiKey: e.POSTHOG_PERSONAL_API_KEY,
    },
    sms: {
      appEnv: e.APP_ENV,
      providers,
      msg91: { authKey: e.MSG91_AUTH_KEY, templates: { deletion_notice: e.MSG91_TEMPLATE_N05 } },
    },
  };
}

export type JobsConfig = ReturnType<typeof readJobsConfig>;

/** The one-off `rekey-phones` run: the new encryption key and the one it replaces, both required. */
export function readRekeyConfig(env: NodeJS.ProcessEnv = process.env) {
  const e = parseEnv(
    z.object({ PHONE_ENCRYPTION_KEY: Key, PHONE_ENCRYPTION_KEY_PREVIOUS: Key }),
    env,
  );
  return { current: e.PHONE_ENCRYPTION_KEY, previous: e.PHONE_ENCRYPTION_KEY_PREVIOUS };
}

/**
 * admin-api (WS4 `secret_env.admin_api`; WS10 request R-2): the common settings, the two phone keys,
 * the IAP audience and Sentry. No JWT or OTP keys: Terraform doesn't give them to admin-api.
 */
const AdminEnv = CommonEnv.extend({
  PHONE_HMAC_KEY: Key,
  PHONE_ENCRYPTION_KEY: Key,
  PHONE_ENCRYPTION_KEY_PREVIOUS: Key.optional(),
  /** A-05 retry builds the export; without it a retry only queues it for the hourly job. */
  EXPORTS_BUCKET: Optional,
  /** The `aud` of IAP's signed header; Terraform sets it from the load balancer backend. */
  IAP_AUDIENCE: z
    .string()
    .regex(
      /^\/projects\/\d+\/global\/backendServices\/\d+$/,
      'must be /projects/<number>/global/backendServices/<id>',
    ),
  SENTRY_DSN: ThirdPartySecret,
});

export function readAdminConfig(env: NodeJS.ProcessEnv = process.env) {
  const e = parseEnv(AdminEnv, env);
  return {
    appEnv: e.APP_ENV,
    logLevel: e.LOG_LEVEL,
    gcpProjectId: e.GCP_PROJECT_ID,
    version: e.K_REVISION,
    iapAudience: e.IAP_AUDIENCE,
    exportsBucket: e.EXPORTS_BUCKET,
    sentryDsn: e.SENTRY_DSN,
    keys: {
      phoneHmac: e.PHONE_HMAC_KEY,
      phoneEncryption: e.PHONE_ENCRYPTION_KEY,
      phoneEncryptionPrevious: e.PHONE_ENCRYPTION_KEY_PREVIOUS,
    },
  };
}

export type AdminConfig = ReturnType<typeof readAdminConfig>;

/**
 * worker (WS4 `tasks_env`): what it needs to check Cloud Tasks' OIDC token. The audience is the
 * worker's own URL; the token's email must be the tasks-invoker service account.
 */
const WorkerEnv = CommonEnv.extend({
  TASKS_WORKER_URL: z.url(),
  TASKS_INVOKER_SA: z.email(),
  SENTRY_DSN: ThirdPartySecret,
});

export function readWorkerConfig(env: NodeJS.ProcessEnv = process.env) {
  const e = parseEnv(WorkerEnv, env);
  return {
    appEnv: e.APP_ENV,
    logLevel: e.LOG_LEVEL,
    gcpProjectId: e.GCP_PROJECT_ID,
    version: e.K_REVISION,
    tasks: { workerUrl: e.TASKS_WORKER_URL, invokerServiceAccount: e.TASKS_INVOKER_SA },
    sentryDsn: e.SENTRY_DSN,
  };
}

export type WorkerConfig = ReturnType<typeof readWorkerConfig>;

/**
 * Third-party settings the owner adds after the first deploy (D14): staging starts without them,
 * production doesn't. Called by each entry point right after it reads its config, so a missing
 * value stops the revision before it serves. Names the settings, never their values. `UNSET`
 * (Secret Manager's placeholder) and an empty value count as missing.
 */
export function checkProductionSettings(
  service: 'api' | 'jobs' | 'admin' | 'worker',
  config: ApiConfig | JobsConfig | AdminConfig | WorkerConfig,
) {
  if (config.appEnv !== 'prod') return;
  const required: Record<string, unknown> = { SENTRY_DSN: config.sentryDsn };
  if (service === 'api') {
    const c = config as ApiConfig;
    Object.assign(required, {
      MSG91_AUTH_KEY: c.msg91.authKey,
      MSG91_TEMPLATE_ID: c.msg91.templateId,
      SMS_APP_HASH: c.msg91.appHash,
      MSG91_TEMPLATE_N05: c.sms.msg91.templates.deletion_notice,
    });
  }
  if (service === 'jobs') {
    const c = config as JobsConfig;
    Object.assign(required, {
      MSG91_AUTH_KEY: c.sms.msg91.authKey,
      MSG91_TEMPLATE_N05: c.sms.msg91.templates.deletion_notice,
    });
  }
  const missing = Object.entries(required)
    .filter(([, v]) => v === undefined)
    .map(([k]) => k);
  if (missing.length > 0) {
    throw new EnvError(
      `Invalid environment. Required when APP_ENV is prod, missing: ${missing.sort().join(', ')}`,
    );
  }
}
