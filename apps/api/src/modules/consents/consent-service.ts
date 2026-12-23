import { schema } from '@paisaroll/db';
import { desc, eq } from 'drizzle-orm';
import type { DbOrTx } from '../../core/db';
import { errors } from '../../core/errors';
import type { ConsentTypeName } from '../config/config-service';

const { consents } = schema;

/** SH-BRD §4.2: both ticks are required to create an account. */
export const REQUIRED_AT_SIGNUP: readonly ConsentTypeName[] = ['terms_privacy', 'account_updates'];

/** The only types the sign-up screen asks for; marketing is optional (conflict-log 64). */
export const ASKED_AT_SIGNUP: readonly ConsentTypeName[] = [...REQUIRED_AT_SIGNUP, 'marketing'];

export type ConsentLocale = (typeof schema.contentLocale.enumValues)[number];
export type ConsentSurface = (typeof schema.consentSurface.enumValues)[number];

export interface ConsentGrantInput {
  type: ConsentTypeName;
  documentVersion: string;
  /** Language the notice was shown in (consents.md §6). */
  locale: ConsentLocale;
}

/**
 * Context stored on every ledger row: device (install id), app version and IP (SH-BRD §4.2), plus
 * who made the change, where, and the request it came with (consents.md §6).
 */
export interface ConsentContext {
  installId: string | null;
  appVersion: string | null;
  ip: string | null;
  at: Date;
  /** `user`, `system` or `staff:<staff id>`. */
  actor: string;
  surface: ConsentSurface;
  requestId: string | null;
}

/**
 * consents §5: a grant against an old MAJOR means the user saw a notice that needs re-consent; a
 * MINOR change (wording, typos) doesn't. Versions are `<MAJOR>.<MINOR>`; any other form needs an
 * exact match.
 */
function grantVersionOk(sent: string, live: string) {
  if (sent === live) return true;
  const a = /^(\d+)\.(\d+)$/.exec(sent);
  const b = /^(\d+)\.(\d+)$/.exec(live);
  return !!a && !!b && a[1] === b[1] && Number(a[2]) <= Number(b[2]);
}

/** Grants must name the live MAJOR version, at or before the live MINOR (consents §5). */
export function checkGrantVersions(
  grants: readonly Pick<ConsentGrantInput, 'type' | 'documentVersion'>[],
  current: Partial<Record<ConsentTypeName, string>>,
  status: 400 | 409,
) {
  for (const g of grants) {
    const live = current[g.type];
    if (!live) throw errors.configUnavailable();
    if (!grantVersionOk(g.documentVersion, live)) throw errors.consentVersionOutdated(status);
  }
}

/** Appends ledger rows. The ledger is never updated or deleted by the app. */
export async function recordConsents(
  db: DbOrTx,
  userId: string,
  rows: readonly {
    type: ConsentTypeName;
    status: 'granted' | 'withdrawn';
    documentVersion: string;
    locale: ConsentLocale;
  }[],
  ctx: ConsentContext,
) {
  if (rows.length === 0) return [];
  return db
    .insert(consents)
    .values(
      rows.map((r) => ({
        userId,
        type: r.type,
        status: r.status,
        documentVersion: r.documentVersion,
        locale: r.locale,
        actor: ctx.actor,
        surface: ctx.surface,
        requestId: ctx.requestId,
        installId: ctx.installId,
        appVersion: ctx.appVersion,
        ip: ctx.ip,
        createdAt: ctx.at,
      })),
    )
    .returning();
}

/** The latest ledger row per type: the current state of each consent the user has answered. */
export async function currentConsents(db: DbOrTx, userId: string) {
  return db
    .selectDistinctOn([consents.type])
    .from(consents)
    .where(eq(consents.userId, userId))
    .orderBy(consents.type, desc(consents.createdAt));
}

export function toConsentDto(row: typeof consents.$inferSelect) {
  return {
    type: row.type,
    status: row.status,
    documentVersion: row.documentVersion,
    updatedAt: row.createdAt.toISOString(),
  };
}
