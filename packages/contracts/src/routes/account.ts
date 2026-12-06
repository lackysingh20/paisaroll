import { createRoute, z } from '@hono/zod-openapi';
import { bearerAuth, errors, IndianMobile, json, Platform, Timestamp, Uuid } from '../common';

export const ConsentType = z
  .enum([
    'terms_privacy',
    'account_updates',
    'marketing',
    'statement_processing',
    'credit_bureau',
    'lender_sharing',
  ])
  .openapi('ConsentType', {
    description:
      'terms_privacy and account_updates are required at sign-up (SH-BRD §4.2). marketing is an optional opt-in. ' +
      'statement_processing is given per upload (SH-BRD §11.5). credit_bureau and lender_sharing are Phase 2 hooks (C6).',
  });

export const ConsentGrant = z
  .object({
    type: ConsentType,
    documentVersion: z.string().openapi({ example: '2026-12-01' }),
  })
  .openapi('ConsentGrant');

export const Me = z
  .object({
    id: Uuid,
    phoneMasked: z.string().openapi({ example: '+91 ••••• ••210' }),
    name: z.string().nullable().openapi({
      description: '2–50 letters and spaces (SH-BRD §4.3). Null until the profile step.',
    }),
    email: z.email().nullable(),
    referralCode: z.string(),
    createdAt: Timestamp,
    onboarding: z.object({
      quizCompleted: z.boolean(),
      trackerSetUp: z.boolean(),
    }),
  })
  .openapi('Me');

export const getMe = createRoute({
  method: 'get',
  path: '/me',
  operationId: 'getMe',
  tags: ['account'],
  summary: 'The signed-in user',
  security: bearerAuth,
  responses: {
    200: { description: 'The user.', content: json(Me) },
    ...errors(401),
  },
});

export const UpdateMeRequest = z
  .object({
    name: z
      .string()
      .regex(/^[A-Za-z ]{2,50}$/)
      .optional(),
    email: z.email().nullable().optional(),
  })
  .openapi('UpdateMeRequest');

export const updateMe = createRoute({
  method: 'patch',
  path: '/me',
  operationId: 'updateMe',
  tags: ['account'],
  summary: 'Update name or email',
  security: bearerAuth,
  request: { body: { content: json(UpdateMeRequest), required: true } },
  responses: {
    200: { description: 'The updated user.', content: json(Me) },
    ...errors(400, 401),
  },
});

export const OtpProof = z
  .object({
    otpRequestId: Uuid,
    code: z.string().regex(/^\d{6}$/),
  })
  .openapi('OtpProof', { description: 'A fresh OTP, required for sensitive actions.' });

export const ChangePhoneRequest = OtpProof.extend({ phone: IndianMobile }).openapi(
  'ChangePhoneRequest',
);

export const changePhone = createRoute({
  method: 'post',
  path: '/me/phone',
  operationId: 'changePhone',
  tags: ['account'],
  summary: 'Change phone number with a fresh OTP sent to the new number',
  security: bearerAuth,
  request: { body: { content: json(ChangePhoneRequest), required: true } },
  responses: {
    200: { description: 'The updated user.', content: json(Me) },
    ...errors(400, 401, 409, 410, 423),
  },
});

export const Consent = z
  .object({
    type: ConsentType,
    status: z.enum(['granted', 'withdrawn']),
    documentVersion: z.string(),
    updatedAt: Timestamp,
  })
  .openapi('Consent');

export const listConsents = createRoute({
  method: 'get',
  path: '/consents',
  operationId: 'listConsents',
  tags: ['account'],
  summary: 'Current status of each consent',
  security: bearerAuth,
  responses: {
    200: { description: 'Consents.', content: json(z.object({ consents: z.array(Consent) })) },
    ...errors(401),
  },
});

export const SetConsentRequest = z
  .object({
    status: z.enum(['granted', 'withdrawn']),
    documentVersion: z.string(),
  })
  .openapi('SetConsentRequest');

export const setConsent = createRoute({
  method: 'put',
  path: '/consents/{type}',
  operationId: 'setConsent',
  tags: ['account'],
  summary: 'Give or withdraw a consent',
  description:
    'Withdrawing is as easy as giving (DPDP). Each change is stored as a new ledger row.',
  security: bearerAuth,
  request: {
    params: z.object({ type: ConsentType }),
    body: { content: json(SetConsentRequest), required: true },
  },
  responses: {
    200: { description: 'The consent after the change.', content: json(Consent) },
    ...errors(400, 401, 409),
  },
});

export const Device = z
  .object({
    deviceId: Uuid,
    platform: Platform,
    model: z.string().nullable(),
    appVersion: z.string(),
    lastSeenAt: Timestamp,
    active: z.boolean().openapi({ description: 'One active device per user (SH-BRD §4.4).' }),
  })
  .openapi('Device');

export const listDevices = createRoute({
  method: 'get',
  path: '/devices',
  operationId: 'listDevices',
  tags: ['account'],
  summary: 'Devices that have signed in',
  security: bearerAuth,
  responses: {
    200: { description: 'Devices.', content: json(z.object({ devices: z.array(Device) })) },
    ...errors(401),
  },
});

export const RegisterPushTokenRequest = z
  .object({ expoPushToken: z.string().min(1) })
  .openapi('RegisterPushTokenRequest');

export const registerPushToken = createRoute({
  method: 'put',
  path: '/devices/push-token',
  operationId: 'registerPushToken',
  tags: ['account'],
  summary: 'Register the Expo push token for this device',
  security: bearerAuth,
  request: { body: { content: json(RegisterPushTokenRequest), required: true } },
  responses: {
    204: { description: 'Saved.' },
    ...errors(400, 401),
  },
});
