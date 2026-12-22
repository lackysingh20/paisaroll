/**
 * Finishing a weekly check-in (PRD §9.6, `POST /checkins/{id}/complete`). After the first one, a
 * user who said "Not now" to reminders is offered them once more (PRD §6.5; WS7's
 * `offerRemindersAgain`).
 *
 * PROPOSED: `checkin_already_completed` (a retry after a lost reply) counts as finished. Returns the
 * coins paid, for the toast; 0 when none were (the daily cap) or when they were paid earlier.
 */
import { ApiError, unwrap, type ApiClient, type components } from '@/core/api';
import { offerRemindersAgain } from '@/features/home/model/prompts';

type Checkin = NonNullable<components['schemas']['Checkin']>;

export async function finishCheckin(
  api: ApiClient,
  checkin: Pick<Checkin, 'id' | 'first'>,
  userId: string,
): Promise<number> {
  let coins = 0;
  try {
    const done = await unwrap(
      api.POST('/checkins/{id}/complete', { params: { path: { id: checkin.id } } }),
    );
    coins = done.coinsAwarded;
  } catch (e) {
    if (!(e instanceof ApiError && e.code === 'checkin_already_completed')) throw e;
  }
  if (checkin.first) offerRemindersAgain(userId);
  return coins;
}
