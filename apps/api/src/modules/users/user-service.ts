import { schema } from '@paisaroll/db';
import { and, desc, eq } from 'drizzle-orm';
import type { DbOrTx } from '../../core/db';
import {
  generateReferralCode,
  maskPhone,
  normaliseReferralCode,
  type PhoneCipher,
} from '../../core/crypto';
import { errors } from '../../core/errors';

const { users, privacyRequests } = schema;
export type UserRow = typeof users.$inferSelect;

export async function findUserByPhoneHmac(db: DbOrTx, phoneHmac: Buffer) {
  const [row] = await db.select().from(users).where(eq(users.phoneHmac, phoneHmac)).limit(1);
  return row ?? null;
}

export async function getUser(db: DbOrTx, userId: string): Promise<UserRow> {
  const [row] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!row) throw errors.unauthorized();
  return row;
}

/** The referrer for a code typed at sign-up; null for unknown or malformed codes (never an error). */
export async function findReferrer(db: DbOrTx, input: string | undefined) {
  const code = input ? normaliseReferralCode(input) : null;
  if (!code) return null;
  const [row] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.referralCode, code))
    .limit(1);
  return row?.id ?? null;
}

/** A referral code no one has yet. 32^8 codes make a clash rare; a race loses to the unique index. */
export async function newReferralCode(db: DbOrTx): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generateReferralCode();
    const [taken] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.referralCode, code))
      .limit(1);
    if (!taken) return code;
  }
  throw new Error('could not find a free referral code');
}

export async function createUser(
  db: DbOrTx,
  input: {
    phone: string;
    phoneHmac: Buffer;
    referredBy: string | null;
    at: Date;
  },
  cipher: PhoneCipher,
): Promise<UserRow> {
  const [row] = await db
    .insert(users)
    .values({
      phoneEnc: cipher.encrypt(input.phone),
      phoneHmac: input.phoneHmac,
      referralCode: await newReferralCode(db),
      referredBy: input.referredBy,
      createdAt: input.at,
      updatedAt: input.at,
    })
    .returning();
  if (!row) throw new Error('user insert returned nothing');
  return row;
}

/** When a waiting account deletion runs (conflict-log 62); null when none is scheduled. */
export async function deletionScheduledFor(db: DbOrTx, user: UserRow): Promise<Date | null> {
  if (user.status !== 'deletion_scheduled') return null;
  const [row] = await db
    .select({ dueAt: privacyRequests.dueAt })
    .from(privacyRequests)
    .where(
      and(
        eq(privacyRequests.userId, user.id),
        eq(privacyRequests.kind, 'delete'),
        eq(privacyRequests.status, 'scheduled'),
      ),
    )
    .orderBy(desc(privacyRequests.requestedAt))
    .limit(1);
  return row?.dueAt ?? null;
}

/** The contract's `Me`. Onboarding flags come from WS6's tables once they exist; false until then. */
export function toMe(user: UserRow, cipher: PhoneCipher, deletionAt: Date | null = null) {
  return {
    id: user.id,
    phoneMasked: maskPhone(cipher.decrypt(user.phoneEnc)),
    name: user.name,
    email: user.email,
    referralCode: user.referralCode,
    createdAt: user.createdAt.toISOString(),
    ...(deletionAt ? { deletionScheduledFor: deletionAt.toISOString() } : {}),
    onboarding: { quizCompleted: false, trackerSetUp: false },
  };
}

/** `Me` for a user row, with the scheduled deletion when there is one. */
export async function loadMe(db: DbOrTx, cipher: PhoneCipher, user: UserRow) {
  return toMe(user, cipher, await deletionScheduledFor(db, user));
}
