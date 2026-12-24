import { schema, type Db } from '@paisaroll/db';
import { and, asc, eq, gt, sql } from 'drizzle-orm';
import type { Clock } from '../../core/clock';
import type { PhoneCipher } from '../../core/crypto';

const { auditLog, users } = schema;

/**
 * Re-encrypts every `phone_enc` still under the previous key (security.md §3 rule 3, ADR 0201).
 * Safe to run again and alongside the api: each batch locks its rows, and rows already under the
 * current key are skipped. A value that no key opens is counted and left as it is.
 *
 * `phone_hmac` is not touched: it has its own key.
 */
export async function rekeyPhones(
  deps: { db: Db; phoneCipher: PhoneCipher; clock: Clock },
  batchSize = 500,
): Promise<{ rekeyed: number; unreadable: number }> {
  const { db, phoneCipher } = deps;
  const header = phoneCipher.currentHeader;
  let rekeyed = 0;
  let unreadable = 0;
  let after: string | undefined;
  for (;;) {
    const last = await db.transaction(async (tx) => {
      const rows = await tx
        .select({ id: users.id, phoneEnc: users.phoneEnc })
        .from(users)
        .where(
          and(
            sql`substring(${users.phoneEnc} from 1 for ${header.length}) <> ${header}`,
            after ? gt(users.id, after) : undefined,
          ),
        )
        .orderBy(asc(users.id))
        .limit(batchSize)
        .for('update');
      for (const row of rows) {
        let phone: string;
        try {
          phone = phoneCipher.decrypt(row.phoneEnc);
        } catch {
          unreadable += 1;
          continue;
        }
        await tx
          .update(users)
          .set({ phoneEnc: phoneCipher.encrypt(phone) })
          .where(eq(users.id, row.id));
        rekeyed += 1;
      }
      return rows.at(-1)?.id;
    });
    if (!last) break;
    after = last;
  }
  await db.insert(auditLog).values({
    at: deps.clock.now(),
    actorType: 'system',
    actor: 'rekey-phones',
    action: 'phone.rekeyed',
    details: { rekeyed, unreadable },
  });
  return { rekeyed, unreadable };
}
