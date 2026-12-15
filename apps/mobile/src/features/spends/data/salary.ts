/**
 * The salary saved from the quiz or plan inputs (`GET /profile/financial`), for P-EMI's share line
 * and P-StmtReview's salary row. Kept in memory for offline reads; null when it's unknown.
 */
import { unwrap } from '@/core/api';

import { memoryCache, useRemote, type RemoteState } from './remote';

const cache = memoryCache<number | null>('salary');

export function useSavedSalary(): RemoteState<number | null> {
  return useRemote(
    'salary',
    (api) =>
      unwrap(api.GET('/profile/financial')).then((p) =>
        p.answers.salary.status === 'known' ? p.answers.salary.value : null,
      ),
    cache,
  ).state;
}
