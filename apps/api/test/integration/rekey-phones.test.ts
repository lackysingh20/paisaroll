/**
 * security.md §3 rule 3 and ADR 0201: the re-key job. After PHONE_ENCRYPTION_KEY changes, the old
 * key stays as PHONE_ENCRYPTION_KEY_PREVIOUS until this job has re-encrypted every `phone_enc`.
 */
import { schema } from '@paisaroll/db';
import { asc, eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { createPhoneCipher } from '../../src/core/crypto';
import { rekeyPhones } from '../../src/modules/privacy/rekey';
import { TEST_ENV } from '../support/config';
import { useHarness } from '../support/harness';

const OLD = TEST_ENV.PHONE_ENCRYPTION_KEY;
const NEW = 'n'.repeat(64);
const PHONES = ['+919811110001', '+919811110002', '+919811110003'];

const h = useHarness();
const rotated = createPhoneCipher(NEW, [OLD]);
const newOnly = createPhoneCipher(NEW);

const users = () => h.db.select().from(schema.users).orderBy(asc(schema.users.phoneHmac));
const run = (batchSize?: number) =>
  rekeyPhones({ db: h.db, phoneCipher: rotated, clock: h.clock }, batchSize);

async function signInAll() {
  for (const phone of PHONES) await h.signIn(phone);
}

describe('re-encrypting phone numbers after a key change', () => {
  it('moves every number to the new key, in batches, and changes nothing else', async () => {
    await signInAll();
    const before = await users();
    expect(await run(2)).toEqual({ rekeyed: 3, unreadable: 0 });
    const after = await users();
    expect(after.map((u) => newOnly.decrypt(u.phoneEnc)).sort()).toEqual(PHONES);
    const rest = (rows: typeof before) => rows.map(({ phoneEnc: _enc, ...row }) => row);
    expect(rest(after)).toEqual(rest(before));
  });

  it('is safe to run again: rows already on the new key are left alone', async () => {
    await signInAll();
    await run();
    const once = await users();
    expect(await run()).toEqual({ rekeyed: 0, unreadable: 0 });
    expect(await users()).toEqual(once);
  });

  it('counts a value no key opens, leaves it as it was and still does the others', async () => {
    await signInAll();
    const [first] = await users();
    const foreign = createPhoneCipher('z'.repeat(64)).encrypt(PHONES[0]!);
    await h.db
      .update(schema.users)
      .set({ phoneEnc: foreign })
      .where(eq(schema.users.id, first!.id));
    expect(await run(1)).toEqual({ rekeyed: 2, unreadable: 1 });
    const left = (await users()).find((u) => u.id === first!.id);
    expect(left!.phoneEnc.equals(foreign)).toBe(true);
  });

  it('is audited as the system, with counts and no phone number', async () => {
    await signInAll();
    await h.db.delete(schema.auditLog);
    await run();
    const logged = await h.db.select().from(schema.auditLog);
    expect(logged).toEqual([
      expect.objectContaining({
        actorType: 'system',
        actor: 'rekey-phones',
        action: 'phone.rekeyed',
        targetUserId: null,
        details: { rekeyed: 3, unreadable: 0 },
      }),
    ]);
  });
});
