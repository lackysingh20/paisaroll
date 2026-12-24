import { schema } from '@paisaroll/db';
import { describe, expect, it } from 'vitest';
import type { TestSmsSender } from '../../../src/core/sms';
import { requestDeletion } from '../../../src/modules/privacy';
import { useHarness } from '../../support/harness';
import { newUser } from './helpers';

// The default deps, as the api builds them: no notice hook passed in.
const h = useHarness();

describe("WS2's deletion start sends N05 through sendDeletionNotice", () => {
  it('sends the SMS once and records it, with no unwired warning', async () => {
    const sms = h.deps.smsSender as TestSmsSender;
    sms.sent.length = 0;
    const u = await newUser(h);
    await requestDeletion(h.deps, u.id, 'under_18');
    await requestDeletion(h.deps, u.id, 'under_18'); // already waiting: no second notice

    expect(sms.sent).toEqual([
      { phone: u.phone, template: 'deletion_notice', vars: { date: '5 Jan 2027' } },
    ]);
    expect(await h.db.select().from(schema.notifications)).toEqual([
      expect.objectContaining({ userId: u.id, kind: 'N05', channel: 'sms', status: 'sent' }),
    ]);
    expect(h.logs.lines.some((l) => l.includes('deletion_notice_unwired'))).toBe(false);
  });

  // Conflict-log 107 G4: only a push has a copy variant; an SMS is recorded with none.
  it('records the SMS with no variant', async () => {
    const u = await newUser(h);
    await requestDeletion(h.deps, u.id, 'under_18');
    const [row] = await h.db.select().from(schema.notifications);
    expect(row).toMatchObject({ kind: 'N05', status: 'sent', variant: null });
  });
});
