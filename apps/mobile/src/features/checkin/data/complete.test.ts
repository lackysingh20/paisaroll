/** Finishing a weekly check-in (PRD §9.6), and the reminders re-offer after the first (PRD §6.5). */
import createClient from 'openapi-fetch';

import type { ApiClient, paths } from '@/core/api';
import { declineReminders, promptDue } from '@/features/home/model/prompts';

import { finishCheckin } from './complete';

const USER = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';
const ID = '0193a1b2-0000-7000-8000-0000000000c1';

function client(status: number, body: unknown): { api: ApiClient; calls: string[] } {
  const calls: string[] = [];
  const api = createClient<paths>({
    baseUrl: 'https://api.test',
    fetch: async (req: Request) => {
      calls.push(`${req.method} ${new URL(req.url).pathname}`);
      return new Response(JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json' },
      });
    },
  });
  return { api, calls };
}

const DONE = { coinsAwarded: 10, coins: { balance: 130 } };
const ALREADY = { error: { code: 'checkin_already_completed', message: 'Already done.' } };

describe('finishCheckin', () => {
  it('the first check-in finishing offers reminders again to a "Not now" user', async () => {
    const user = `${USER}-first`;
    declineReminders(user);
    expect(promptDue(user, 'notifPrime')).toBe(false);
    const { api, calls } = client(200, DONE);
    await finishCheckin(api, { id: ID, first: true }, user);
    expect(calls).toEqual([`POST /checkins/${ID}/complete`]);
    expect(promptDue(user, 'notifPrime')).toBe(true);
  });

  it('a later check-in does not offer reminders again', async () => {
    const user = `${USER}-later`;
    declineReminders(user);
    await finishCheckin(client(200, DONE).api, { id: ID, first: false }, user);
    expect(promptDue(user, 'notifPrime')).toBe(false);
  });

  it('already finished on the server (a retry after a lost reply) still counts as finished', async () => {
    const user = `${USER}-retry`;
    declineReminders(user);
    await finishCheckin(client(409, ALREADY).api, { id: ID, first: true }, user);
    expect(promptDue(user, 'notifPrime')).toBe(true);
  });

  it('a failed finish does not offer reminders again, and the error is passed on', async () => {
    const user = `${USER}-fail`;
    declineReminders(user);
    const fault = { error: { code: 'internal_error', message: 'Something went wrong.' } };
    await expect(
      finishCheckin(client(500, fault).api, { id: ID, first: true }, user),
    ).rejects.toMatchObject({ code: 'internal_error' });
    expect(promptDue(user, 'notifPrime')).toBe(false);
  });
});
