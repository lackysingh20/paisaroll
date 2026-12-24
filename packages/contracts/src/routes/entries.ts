import { createRoute, z } from '@hono/zod-openapi';
import {
  bearerAuth,
  Bucket,
  Category,
  Cursor,
  errors,
  IsoDate,
  json,
  MAX_DB_INT,
  PageQuery,
  Paise,
  Timestamp,
  Uuid,
} from '../common';
import { CoinBalance, Streak } from './rewards';

/**
 * Offline entry sync: batch push and cursor pull (offline-sync.md §5–§8). Entries are created on
 * the phone with UUIDv7 ids; every event's id is its idempotency key. Unknown fields are rejected.
 */

/** ₹1–₹10,00,000 (SH §10.5). */
const EntryAmount = Paise.min(100).max(100_000_000);
const Note = z.string().max(40).openapi({ description: 'At most 40 characters (SH §10.5).' });

export const EntryType = z
  .enum(['expense', 'income', 'investment', 'card_bill_payment', 'salary', 'goal_deposit'])
  .openapi('EntryType', {
    description:
      'The phone creates expense, income and investment (investment is Proposed, categories.md §8.4). ' +
      'The server creates card_bill_payment (bill marked paid), salary (salary credit) and goal_deposit (negative for a withdrawal).',
  });

export const EntrySource = z
  .enum(['manual', 'voice', 'text', 'statement', 'bill', 'system'])
  .openapi('EntrySource', { description: 'The phone can send only manual, voice or text.' });

export const IncomeKind = z
  .enum(['bonus', 'freelance', 'gift', 'refund', 'other'])
  .openapi('IncomeKind', {
    description: 'A refund names the category it came back to (categories.md §8.3).',
  });

const DeviceSource = z.enum(['manual', 'voice', 'text']);

export const NewEntry = z
  .discriminatedUnion('type', [
    z
      .object({
        type: z.literal('expense'),
        amountPaise: EntryAmount,
        category: Category,
        note: Note.optional(),
        entryDate: IsoDate,
        source: DeviceSource,
      })
      .strict(),
    z
      .object({
        type: z.literal('income'),
        amountPaise: EntryAmount,
        incomeKind: IncomeKind,
        category: Category.optional().openapi({
          description: 'Required when incomeKind is refund.',
        }),
        note: Note.optional(),
        entryDate: IsoDate,
        source: DeviceSource,
      })
      .strict(),
    z
      .object({
        type: z.literal('investment'),
        amountPaise: EntryAmount,
        note: Note.optional(),
        entryDate: IsoDate,
        source: DeviceSource,
      })
      .strict(),
  ])
  .openapi('NewEntry');

export const EntryPatch = z
  .object({
    amountPaise: EntryAmount.optional(),
    category: Category.optional(),
    incomeKind: IncomeKind.optional(),
    note: Note.nullable().optional(),
    entryDate: IsoDate.optional(),
  })
  .strict()
  .openapi('EntryPatch', { description: 'Only the fields that changed. The type never changes.' });

const eventBase = {
  eventId: Uuid.openapi({ description: 'UUIDv7, one per change; also the idempotency key.' }),
  entityId: Uuid,
  occurredAt: Timestamp.openapi({ description: 'Device clock when the user saved it.' }),
};

export const SyncEvent = z
  .discriminatedUnion('op', [
    z.object({ ...eventBase, op: z.literal('entry.create'), payload: NewEntry }).strict(),
    z
      .object({
        ...eventBase,
        op: z.literal('entry.update'),
        baseVersion: z.number().int().positive().max(MAX_DB_INT),
        payload: EntryPatch,
      })
      .strict(),
    z
      .object({
        ...eventBase,
        op: z.literal('entry.delete'),
        baseVersion: z.number().int().positive().max(MAX_DB_INT),
      })
      .strict(),
    z
      .object({
        ...eventBase,
        op: z.literal('day.no_spend'),
        payload: z.object({ day: IsoDate }).strict(),
      })
      .strict()
      .openapi({
        description:
          '"No spend today" (conflict-log 33): at most one per IST day, today only, only while the day has no entry. ' +
          'entityId is the marker id.',
      }),
  ])
  .openapi('SyncEvent');

export const PushEntriesRequest = z
  .object({
    deviceId: Uuid,
    clientTime: Timestamp.openapi({
      description: 'Device clock at send, for clock correction (offline-sync.md §9).',
    }),
    // Wide on purpose: a phone whose clock was reset can report decades, and must still sync.
    outboxOldestAgeSec: z.number().int().min(0).max(MAX_DB_INT),
    events: z.array(SyncEvent).min(1).max(100),
  })
  .openapi('PushEntriesRequest');

export const SyncRejectCode = z
  .enum([
    'invalid_entry',
    'entry_date_in_future',
    'cycle_closed',
    'already_marked',
    'day_has_entries',
    'not_today',
    'id_conflict',
    'read_only_entry',
    'tracker_not_set_up',
  ])
  .openapi('SyncRejectCode');

const EntityRef = z.object({
  id: Uuid,
  version: z.number().int().positive(),
  changeSeq: z.number().int().positive(),
});

export const PushResult = z
  .discriminatedUnion('status', [
    z.object({ eventId: Uuid, status: z.literal('applied'), entity: EntityRef }),
    z.object({ eventId: Uuid, status: z.literal('duplicate'), entity: EntityRef }),
    z.object({ eventId: Uuid, status: z.literal('rejected'), code: SyncRejectCode }),
    z.object({ eventId: Uuid, status: z.literal('gone') }),
  ])
  .openapi('PushResult');

export const PushEntriesResponse = z
  .object({
    serverTime: Timestamp,
    results: z.array(PushResult),
    authoritative: z.object({ streak: Streak, coins: CoinBalance }),
  })
  .openapi('PushEntriesResponse');

export const pushEntries = createRoute({
  method: 'post',
  path: '/entries',
  operationId: 'pushEntries',
  tags: ['entries'],
  summary: 'Push a batch of offline changes',
  description:
    '200 whenever the batch was processed, even if some events were rejected (offline-sync.md §6). ' +
    '403 device_mismatch when the device is not the session device; 413 batch_too_large; 429 and 503 carry Retry-After.',
  security: bearerAuth,
  request: { body: { content: json(PushEntriesRequest), required: true } },
  responses: {
    200: { description: 'Per-event results.', content: json(PushEntriesResponse) },
    ...errors(400, 401, 403, 410, 413, 429, 503),
  },
});

export const Entry = z
  .object({
    id: Uuid,
    version: z.number().int().positive(),
    changeSeq: z.number().int().positive(),
    deleted: z.literal(false),
    type: EntryType,
    amountPaise: Paise.openapi({
      description: 'Always positive except a goal_deposit withdrawal.',
    }),
    category: Category.nullable(),
    incomeKind: IncomeKind.nullable(),
    note: z.string().nullable(),
    entryDate: IsoDate,
    source: EntrySource,
    occurredAt: Timestamp,
    goalId: Uuid.nullable(),
    billId: Uuid.nullable(),
  })
  .openapi('Entry');

export const EntryTombstone = z
  .object({
    id: Uuid,
    version: z.number().int().positive(),
    changeSeq: z.number().int().positive(),
    deleted: z.literal(true),
  })
  .openapi('EntryTombstone');

export const PullEntriesQuery = z.object({
  cursor: Cursor.optional().openapi({
    param: { name: 'cursor', in: 'query' },
    description: 'Omit for a first sync: entries from the start of the previous cycle.',
  }),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(1000)
    .default(500)
    .openapi({ param: { name: 'limit', in: 'query' } }),
});

export const pullEntries = createRoute({
  method: 'get',
  path: '/entries',
  operationId: 'pullEntries',
  tags: ['entries'],
  summary: 'Pull changes after a cursor',
  description:
    'Changes in commit order, including server-made entries and tombstones (offline-sync.md §7). ' +
    '410 cursor_expired for a cursor older than the tombstone window or from another sync epoch: resync.',
  security: bearerAuth,
  request: { query: PullEntriesQuery },
  responses: {
    200: {
      description: 'A page of changes.',
      content: json(
        z.object({
          changes: z.array(z.union([Entry, EntryTombstone])),
          nextCursor: Cursor,
          hasMore: z.boolean(),
          syncEpoch: z.number().int().positive(),
          windowStart: IsoDate.nullable().openapi({
            description:
              'A first sync (no cursor) and its later pages send only entries dated on or after this day: the start ' +
              'of the previous cycle, or today before tracker setup (offline-sync.md §7, Proposed). Older entries ' +
              'stay on the server (GET /cycles/{start}/entries); after a resync the phone re-pushes a lost entry ' +
              'only if it is dated on or after this day (§13). Null once the first sync is done: later pulls send ' +
              'every change, whatever its date.',
          }),
        }),
      ),
    },
    ...errors(400, 401, 403, 410),
  },
});

export const listCycleEntries = createRoute({
  method: 'get',
  path: '/cycles/{start}/entries',
  operationId: 'listCycleEntries',
  tags: ['entries'],
  summary: 'Entries of an older cycle, newest first',
  description: 'For cycles the phone no longer keeps (offline-sync.md §3 retention). Online only.',
  security: bearerAuth,
  request: { params: z.object({ start: IsoDate }), query: PageQuery },
  responses: {
    200: {
      description: 'A page of entries.',
      content: json(
        z.object({
          entries: z.array(Entry),
          nextCursor: Cursor.nullable(),
          bucketCategories: z.record(Bucket, z.array(Category)).openapi({
            description:
              'Which categories were in each bucket that cycle: the map a closed cycle closed with, ' +
              "today's for the open one (owner B3; categories.md §5 rule 3). P-Bucket's See entries " +
              'filters by it, so the list matches the bar.',
          }),
        }),
      ),
    },
    ...errors(400, 401, 403, 404),
  },
});
