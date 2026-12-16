import { submitParserCorrections } from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { describe, expect, it } from 'vitest';
import { expectContract, useHarness, DOC_VERSION } from '../../support/harness';
import { newUser, type User } from './helpers';

const h = useHarness();
const correction = { phrase: '  Chai  SUTTA ', category: 'food', engineVersion: '1.0.0' };

const consent = (u: User, status: 'granted' | 'withdrawn') =>
  u.as('PUT', '/consents/parser_improvement', { status, documentVersion: DOC_VERSION });

describe('POST /parser/corrections (consents.md §4.4)', () => {
  it('403 consent_required until the user allows it, and again after withdrawing', async () => {
    const u = await newUser(h);
    const before = await u.as('POST', '/parser/corrections', { corrections: [correction] });
    expectContract(before, submitParserCorrections, 403);
    expect(before.body.error.code).toBe('consent_required');

    expect((await consent(u, 'granted')).status).toBe(200);
    h.clock.advance(1000);
    expect((await consent(u, 'withdrawn')).status).toBe(200);
    const after = await u.as('POST', '/parser/corrections', { corrections: [correction] });
    expect(after.status).toBe(403);
    expect(await h.db.select().from(schema.parserCorrections)).toEqual([]);
  });

  it('202 with consent: stored lower-case with single spaces and no user link', async () => {
    const u = await newUser(h);
    expect((await consent(u, 'granted')).status).toBe(200);
    const res = await u.as('POST', '/parser/corrections', { corrections: [correction] });
    expect(res.status).toBe(202);
    const rows = await h.db.select().from(schema.parserCorrections);
    expect(rows).toMatchObject([
      { phrase: 'chai sutta', category: 'food', engineVersion: '1.0.0' },
    ]);
    expect(Object.keys(rows[0]!).sort()).toEqual(
      ['category', 'createdAt', 'engineVersion', 'id', 'phrase'].sort(),
    );
  });

  it('400 for a phrase with digits or @ (amounts, phone numbers, UPI ids)', async () => {
    const u = await newUser(h);
    expect((await consent(u, 'granted')).status).toBe(200);
    for (const phrase of ['chai 20', 'paid to ravi@upi']) {
      const res = await u.as('POST', '/parser/corrections', {
        corrections: [{ ...correction, phrase }],
      });
      expect(res.status).toBe(400);
    }
    expect(await h.db.select().from(schema.parserCorrections)).toEqual([]);
  });
});
