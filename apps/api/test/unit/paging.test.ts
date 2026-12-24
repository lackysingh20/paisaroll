import { describe, expect, it } from 'vitest';
import { pageOfList } from '../../src/core/paging';

const row = (at: string, id: string) => ({ at, id });
const ROWS = [row('2', 'b'), row('1', 'd'), row('3', 'a'), row('2', 'c'), row('2', 'a')];
const read = (rows: typeof ROWS, limit: number, cursor?: string) =>
  pageOfList(rows, { limit, cursor }, ['desc', 'asc'], (r) => [r.at, r.id]);
const names = (rows: typeof ROWS) => rows.map((r) => r.at + r.id);

describe('a list read whole, a page at a time (api.md rule 9)', () => {
  it('keeps one order, whatever order the rows come in', () => {
    const all = ['3a', '2a', '2b', '2c', '1d'];
    expect(names(read(ROWS, 100).rows)).toEqual(all);
    expect(names(read([...ROWS].reverse(), 100).rows)).toEqual(all);
    expect(read(ROWS, 5).nextCursor).toBeNull();
    expect(read([], 5)).toEqual({ rows: [], nextCursor: null });
  });

  it('goes on after the last row shown, also when that row has gone', () => {
    const first = read(ROWS, 2);
    const left = ROWS.filter((r) => r.at + r.id !== '2a');
    expect(names(read(left, 2, first.nextCursor!).rows)).toEqual(['2b', '2c']);
  });

  it.each(['x', '', 'bnVsbA', Buffer.from('["1"]').toString('base64url'), 'WzEsMl0'])(
    'refuses a forged cursor: %j',
    (cursor) => {
      expect(() => read(ROWS, 2, cursor)).toThrowError(
        expect.objectContaining({ code: 'invalid_request' }) as Error,
      );
    },
  );
});
