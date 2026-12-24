import { createRoute } from '@hono/zod-openapi';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { inexact, watchBodies } from '../support/exact-responses';

/** The watcher both integration harnesses use, on answers made to be wrong. */
const Bill = z.object({
  id: z.uuid(),
  name: z.string().optional(),
  at: z.object({ day: z.int() }),
});
const json = <T extends z.ZodType>(schema: T) => ({ 'application/json': { schema } });
const getBill = createRoute({
  method: 'get',
  path: '/bills/{id}',
  responses: {
    200: { description: 'The bill.', content: json(Bill) },
    204: { description: 'Nothing.' },
  },
});
const good = { id: '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f', at: { day: 3 } };
const answer = (body: unknown, status = 200, type = 'application/json; charset=UTF-8') =>
  inexact(getBill, status, type, typeof body === 'string' ? body : JSON.stringify(body));

describe('a success answer', () => {
  it('that is exactly its schema passes, with or without an optional field', () => {
    expect(answer(good)).toEqual([]);
    expect(answer({ ...good, name: 'Rent' })).toEqual([]);
    expect(inexact(getBill, 204, null, '')).toEqual([]);
  });

  it.each([
    ['an extra field', { ...good, userId: 'x' }, 'not exactly the schema'],
    ['an extra field inside another', { ...good, at: { day: 3, zone: 'IST' } }, 'not exactly'],
    ['a missing field', { id: good.id }, 'at:'],
    ['a wrong type', { ...good, at: { day: '3' } }, 'at.day:'],
  ])('with %s fails', (_, body, says) => {
    expect(answer(body).join()).toContain(says);
  });

  it('with a status, a type or a body the route does not declare fails', () => {
    expect(answer(good, 201)).toEqual(['201 is not declared']);
    expect(answer('id', 200, 'text/csv')).toEqual(['text/csv is not declared for 200']);
    expect(inexact(getBill, 204, null, '{}')).toEqual(['204 declares no body, and sent one']);
  });
});

it('the watcher throws on a wrong success and leaves an error to the other watcher', async () => {
  let res = () => Response.json({ ...good, extra: 1 });
  const app = {
    request: (_path: string, _init?: RequestInit): Response | Promise<Response> => res(),
  };
  watchBodies(app, [getBill]);
  await expect(async () => app.request('/bills/1?x=1')).rejects.toThrow('GET /bills/1?x=1');
  await expect(async () => app.request('/other')).rejects.toThrow('no such route');
  res = () => Response.json({ ...good, extra: 1 }, { status: 500 });
  expect((await app.request('/bills/1')).status).toBe(500);
  res = () => Response.json(good);
  expect(await (await app.request('/bills/1')).json()).toEqual(good);
});
