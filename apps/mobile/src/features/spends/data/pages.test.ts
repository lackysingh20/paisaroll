import { everyPage, joinRows } from './pages';

const idOf = (r: { id: string }) => r.id;
const ids = (...all: string[]) => all.map((id) => ({ id }));

describe('everyPage', () => {
  it('follows the cursor to the end, in order', async () => {
    const pages: Record<string, { rows: string[]; nextCursor: string | null }> = {
      first: { rows: ['a', 'b'], nextCursor: 'x' },
      x: { rows: ['c'], nextCursor: 'y' },
      y: { rows: ['d'], nextCursor: null },
    };
    const load = jest.fn(async (cursor?: string) => pages[cursor ?? 'first']!);
    expect(await everyPage(load)).toEqual(['a', 'b', 'c', 'd']);
    expect(load.mock.calls.map(([c]) => c)).toEqual([undefined, 'x', 'y']);
  });

  it('fails when a page fails: part of a list is not the list', async () => {
    const load = async (cursor?: string) => {
      if (cursor) throw new Error('offline');
      return { rows: ['a'], nextCursor: 'x' };
    };
    await expect(everyPage(load)).rejects.toThrow('offline');
  });
});

describe('joinRows', () => {
  it('leaves out a row that is shown already', () => {
    expect(joinRows(ids('a', 'b'), ids('b', 'c'), idOf)).toEqual(ids('a', 'b', 'c'));
  });
});
