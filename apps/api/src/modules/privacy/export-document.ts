import { schema } from '@paisaroll/db';
import { asc, eq, getTableName } from 'drizzle-orm';
import type { DbOrTx } from '../../core/db';
import { maskPhone, type PhoneCipher } from '../../core/crypto';
import {
  DOMAIN_EXPORTED_TABLES,
  DOMAIN_NOT_EXPORTED,
  exportUserDomainData,
} from '../domain-privacy';

const s = schema;

/**
 * The data export file (retention.md §8; dpdp.md D17), one JSON document. Every field is chosen
 * here by name, never copied from a whole row, so a column added later stays out until someone
 * decides it belongs. Never included: the internal score, weights, thresholds or plank counts
 * (`assessments.internal`; product rule 1, dpdp.md L7). A test walks the whole file for them.
 */
export const EXPORT_FORMAT_VERSION = 1;

/** PROPOSED: the processors in dpdp.md §7 that receive app users' data in V1. */
export const PROCESSORS = [
  { name: 'Google Cloud', purpose: 'Hosting and storage, in Mumbai (backups in Delhi)' },
  { name: 'MSG91', purpose: 'Sends sign-in codes and service messages by SMS' },
  {
    name: 'Meta (WhatsApp Business Platform)',
    purpose: 'Sign-in codes on WhatsApp, if you choose it; support chat',
  },
  { name: 'Expo', purpose: 'Delivers push notifications and app updates' },
  { name: 'Google Firebase Cloud Messaging', purpose: 'Delivers push notifications on Android' },
  { name: 'Apple Push Notification service', purpose: 'Delivers push notifications on iPhone' },
  { name: 'Sentry', purpose: 'Crash and error reports, without your name, number or email' },
  { name: 'PostHog', purpose: 'Product analytics, only if you allow it' },
  { name: 'Google Play Integrity and Apple App Attest', purpose: 'Checks that the app is genuine' },
  {
    name: 'Google Play Install Referrer',
    purpose: 'Tells the app which invite link you used (Android)',
  },
] as const;

/**
 * User-linked tables (the erasure lists in erasure.ts) that are not in the file, and why. A guard
 * test fails when a user-linked table is in neither the file nor this list.
 */
export const NOT_EXPORTED: Record<string, string> = {
  sessions:
    'Sign-in security records (token hashes); the devices list shows where you are signed in',
  ...DOMAIN_NOT_EXPORTED,
  audit_log: 'Internal records of staff and system actions; holds no personal data',
};

const iso = (d: Date | null) => (d ? d.toISOString() : null);

export async function buildExportDocument(
  db: DbOrTx,
  deps: { phoneCipher: PhoneCipher },
  userId: string,
  generatedAt: Date,
) {
  const [user] = await db.select().from(s.users).where(eq(s.users.id, userId)).limit(1);
  if (!user) throw new Error('export: user not found');

  const [domain, moments, consents, devices, entitlement, requests] = await Promise.all([
    exportUserDomainData(db, userId),
    db
      .select()
      .from(s.userMoments)
      .where(eq(s.userMoments.userId, userId))
      .orderBy(asc(s.userMoments.seenAt)),
    db
      .select()
      .from(s.consents)
      .where(eq(s.consents.userId, userId))
      .orderBy(asc(s.consents.createdAt)),
    db
      .select()
      .from(s.devices)
      .where(eq(s.devices.userId, userId))
      .orderBy(asc(s.devices.firstSeenAt)),
    db.select().from(s.entitlements).where(eq(s.entitlements.userId, userId)),
    db
      .select()
      .from(s.privacyRequests)
      .where(eq(s.privacyRequests.userId, userId))
      .orderBy(asc(s.privacyRequests.requestedAt)),
  ]);

  const ent = entitlement[0];

  return {
    format: 'paisaroll-data-export',
    formatVersion: EXPORT_FORMAT_VERSION,
    generatedAt: generatedAt.toISOString(),
    about: {
      amounts: 'Amounts ending in "Paise" are in paise: ₹1 is 100 paise.',
      times: 'Times are in UTC (ISO 8601). Days and dates are Indian Standard Time.',
      notIncluded: [
        'The internal numbers behind your money level: the level is explained in words instead.',
        ...Object.values(NOT_EXPORTED),
      ],
    },
    profile: {
      userId: user.id,
      name: user.name,
      email: user.email,
      phone: maskPhone(deps.phoneCipher.decrypt(user.phoneEnc)),
      referralCode: user.referralCode,
      status: user.status,
      joinedAt: iso(user.createdAt),
    },
    ...domain,
    momentsSeen: moments.map((m) => ({ moment: m.moment, seenAt: iso(m.seenAt) })),
    consentHistory: consents.map((c) => ({
      type: c.type,
      status: c.status,
      documentVersion: c.documentVersion,
      locale: c.locale,
      actor: c.actor,
      surface: c.surface,
      appVersion: c.appVersion,
      installId: c.installId,
      ip: c.ip,
      at: iso(c.createdAt),
    })),
    devices: devices.map((d) => ({
      installId: d.installId,
      platform: d.platform,
      model: d.model,
      osVersion: d.osVersion,
      appVersion: d.appVersion,
      integrityCheck: d.attestation,
      integrityCheckedAt: iso(d.attestedAt),
      active: d.active,
      firstSeenAt: iso(d.firstSeenAt),
      lastSeenAt: iso(d.lastSeenAt),
    })),
    plus: ent
      ? { active: ent.plusActive, source: ent.source, expiresAt: iso(ent.expiresAt) }
      : null,
    privacyRequests: requests.map((r) => ({
      kind: r.kind,
      status: r.status,
      requestedAt: iso(r.requestedAt),
      dueBy: iso(r.dueAt),
      completedAt: iso(r.completedAt),
    })),
    processors: PROCESSORS,
  };
}

/** The user-linked tables the file reads, for the guard test. */
export const EXPORTED_TABLES = [
  ...[s.users, s.userMoments, s.consents, s.devices, s.entitlements, s.privacyRequests].map(
    (table) => getTableName(table),
  ),
  ...DOMAIN_EXPORTED_TABLES,
];
