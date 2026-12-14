import { createRoute, z } from '@hono/zod-openapi';
import { bearerAuth, Category, errors, IndianMobile, IsoDate, json, Uuid } from '../common';
import { SendOtpResponse } from './auth';
import { DeletionRequest } from './privacy';

/**
 * Smaller route groups: reminder preferences, one-time moments, parser corrections, anonymous
 * pre-sign-up counters and the web deletion page.
 */

// ---- reminders (notifications.md §1.3) ----

export const NotificationPrefs = z
  .object({
    daily: z.boolean(),
    dailyTime: z
      .string()
      .regex(/^(0[89]|1\d|2[01]):(00|15|30|45)$/)
      .openapi({
        description: '08:00–21:45 IST in 15-minute steps; default 21:00 (Proposed).',
        example: '21:00',
      }),
    bills: z.boolean(),
    salaryDay: z.boolean(),
    checkin: z.boolean(),
    goalsLevels: z.boolean(),
    coinsInvites: z.boolean(),
  })
  .openapi('NotificationPrefs', {
    description:
      'Switches under the master switch, which is the reminders consent (PUT /consents/reminders). ' +
      'Login, security and privacy messages are always on.',
  });

export const getNotificationPrefs = createRoute({
  method: 'get',
  path: '/notification-prefs',
  operationId: 'getNotificationPrefs',
  tags: ['account'],
  summary: 'Reminder switches and the daily reminder time',
  security: bearerAuth,
  responses: {
    200: { description: 'Preferences.', content: json(NotificationPrefs) },
    ...errors(401, 403),
  },
});

export const setNotificationPrefs = createRoute({
  method: 'put',
  path: '/notification-prefs',
  operationId: 'setNotificationPrefs',
  tags: ['account'],
  summary: 'Change reminder switches',
  security: bearerAuth,
  request: { body: { content: json(NotificationPrefs), required: true } },
  responses: {
    200: { description: 'Preferences.', content: json(NotificationPrefs) },
    ...errors(400, 401, 403),
  },
});

// ---- one-time moments (prd-v1.md §14.1 rule 5) ----

export const Moment = z
  .enum([
    'analytics_card',
    'reminders_prompt',
    'reminders_prompt_retry',
    'parser_prompt',
    'money_type_reveal',
    'first_checkin',
    'freeze_intro',
    'invite_prompt',
  ])
  .openapi('Moment', {
    description: 'Shown once per account, so a new phone does not repeat them (Proposed).',
  });

export const listMoments = createRoute({
  method: 'get',
  path: '/me/moments',
  operationId: 'listMoments',
  tags: ['account'],
  summary: 'One-time moments already seen',
  security: bearerAuth,
  responses: {
    200: { description: 'Seen moments.', content: json(z.object({ seen: z.array(Moment) })) },
    ...errors(401, 403),
  },
});

export const markMomentSeen = createRoute({
  method: 'put',
  path: '/me/moments/{moment}',
  operationId: 'markMomentSeen',
  tags: ['account'],
  summary: 'Record that a one-time moment was shown',
  security: bearerAuth,
  request: { params: z.object({ moment: Moment }) },
  responses: {
    204: { description: 'Recorded. Idempotent.' },
    ...errors(400, 401, 403),
  },
});

// ---- parser corrections (consents.md §4.4; categories.md §9.4) ----

export const ParserCorrection = z
  .object({
    phrase: z
      .string()
      .regex(/^[^\d@]{1,60}$/)
      .openapi({
        description:
          'The words only, lower-case: no digits, amounts, dates, names, UPI ids or emails.',
      }),
    category: Category,
    engineVersion: z.string().max(20),
  })
  .openapi('ParserCorrection');

export const submitParserCorrections = createRoute({
  method: 'post',
  path: '/parser/corrections',
  operationId: 'submitParserCorrections',
  tags: ['entries'],
  summary: 'Share anonymised category corrections',
  description:
    'Only with the parser_improvement consent (403 consent_required otherwise). Stored without any user link.',
  security: bearerAuth,
  request: {
    body: {
      content: json(z.object({ corrections: z.array(ParserCorrection).min(1).max(20) })),
      required: true,
    },
  },
  responses: {
    202: { description: 'Accepted.' },
    ...errors(400, 401, 403),
  },
});

// ---- anonymous pre-sign-up counters (events.md §3 rule 5; consents.md §10 option A, Proposed) ----

export const FunnelStep = z
  .enum([
    'intro_viewed',
    'intro_completed',
    'quiz_started',
    'quiz_step_completed_1',
    'quiz_step_completed_2',
    'quiz_step_completed_3',
    'quiz_step_completed_4',
    'quiz_step_completed_5',
    'quiz_skipped',
    'quiz_completed',
    'quiz_blocked_under_18',
    'reveal_viewed',
    'reveal_cta_tapped_save_plan',
  ])
  .openapi('FunnelStep', { description: 'The events marked ⓐ in events.md §4.' });

export const countFunnelStep = createRoute({
  method: 'post',
  path: '/metrics/funnel',
  operationId: 'countFunnelStep',
  tags: ['platform'],
  summary: 'Count a pre-sign-up step',
  description:
    'Public and anonymous: a step name and an IST date only, with no user, device or install id. The IP is used for ' +
    'rate limiting only and never stored with the counter. Pending legal sign-off (consents.md §10).',
  request: {
    body: { content: json(z.object({ step: FunnelStep, day: IsoDate }).strict()), required: true },
  },
  responses: {
    204: { description: 'Counted.' },
    ...errors(400, 429),
  },
});

// ---- web deletion page, paisaroll.com/delete-account (W-01; website-setup.md §5) ----

export const sendWebDeletionOtp = createRoute({
  method: 'post',
  path: '/web/privacy/delete/otp',
  operationId: 'sendWebDeletionOtp',
  tags: ['privacy'],
  summary: 'Web deletion: send a code to the account’s number',
  description:
    'Public; CORS only from https://paisaroll.com. Same OTP limits and lockouts as sign-in. The answer is the same ' +
    'whether or not the number has an account ("If this number has an account, we sent a code"); a code is sent only if it does.',
  request: { body: { content: json(z.object({ phone: IndianMobile }).strict()), required: true } },
  responses: {
    202: { description: 'Accepted.', content: json(SendOtpResponse) },
    ...errors(400, 423, 429, 503),
  },
});

export const requestWebDeletion = createRoute({
  method: 'post',
  path: '/web/privacy/delete',
  operationId: 'requestWebDeletion',
  tags: ['privacy'],
  summary: 'Web deletion: confirm with the code',
  description:
    'Same effect as POST /privacy/delete: switched off and signed out at once, cancellable by signing in within 30 days, ' +
    'erased on day 30 (conflict-log 62). Recorded with source web.',
  request: {
    body: {
      content: json(
        z
          .object({ phone: IndianMobile, otpRequestId: Uuid, code: z.string().regex(/^\d{6}$/) })
          .strict(),
      ),
      required: true,
    },
  },
  responses: {
    202: { description: 'Scheduled.', content: json(DeletionRequest) },
    ...errors(400, 410, 423, 429),
  },
});
