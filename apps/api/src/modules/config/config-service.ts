import { schema } from '@paisaroll/db';
import { desc } from 'drizzle-orm';
import type { DbOrTx } from '../../core/db';

const { appConfig } = schema;

export type ConsentTypeName = (typeof schema.consentType.enumValues)[number];

/** The live remote config: the highest `app_config` version (data-model.md). */
export async function liveConfig(db: DbOrTx) {
  const [row] = await db.select().from(appConfig).orderBy(desc(appConfig.version)).limit(1);
  return row ?? null;
}

/**
 * Current document version of each consent (ADR 0200): the live config's
 * `values["consent.<type>.version"]`. Types without a published version are absent.
 */
export async function consentVersions(
  db: DbOrTx,
): Promise<Partial<Record<ConsentTypeName, string>>> {
  const row = await liveConfig(db);
  const out: Partial<Record<ConsentTypeName, string>> = {};
  if (!row) return out;
  for (const type of schema.consentType.enumValues) {
    const v = row.values[consentVersionKey(type)];
    if (typeof v === 'string' && v.length > 0) out[type] = v;
  }
  return out;
}

export const consentVersionKey = (type: ConsentTypeName) => `consent.${type}.version`;
