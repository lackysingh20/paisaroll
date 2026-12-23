import type { useHarness } from './harness';

type Query = (...args: unknown[]) => unknown;

/** Runs `work` and returns the SQL statements it sent, begin and commit included. */
export async function statementsOf(
  pool: ReturnType<typeof useHarness>['pool'],
  work: () => Promise<unknown>,
): Promise<string[]> {
  const sent: string[] = [];
  const watched = new Map<{ query: Query }, Query>();
  const watch = (acquired: unknown) => {
    const client = acquired as { query: Query };
    if (watched.has(client)) return;
    const query = client.query;
    watched.set(client, query);
    client.query = function (...args) {
      const q = args[0] as string | { text: string };
      sent.push(typeof q === 'string' ? q : q.text);
      return query.apply(this, args);
    };
  };
  pool.on('acquire', watch);
  try {
    await work();
  } finally {
    pool.off('acquire', watch);
    for (const [client, query] of watched) client.query = query;
  }
  return sent;
}
