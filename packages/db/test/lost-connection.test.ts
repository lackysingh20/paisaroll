import pg from 'pg';
import { expect, it, vi } from 'vitest';
import { createDb } from '../src/index';

// Node ends a process whose 'error' event has no listener, so one closed connection would stop the
// api. The api's db-connection-lost test does the same against a real Postgres.
it('a lost connection is logged once, by its code, and never thrown', () => {
  const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const { pool } = createDb({});
  const client = new pg.Client();
  pool.emit('connect', client);
  const lost = Object.assign(new Error('value 9876543210'), { code: '57P01' });
  client.emit('error', lost);
  client.emit('error', new Error('Connection terminated unexpectedly'));
  pool.emit('error', lost, client);
  expect(logged.mock.calls).toEqual([
    ['{"severity":"WARNING","message":"database connection lost","code":"57P01"}'],
  ]);
  logged.mockRestore();
});
