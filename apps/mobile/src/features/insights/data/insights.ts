/**
 * Insights from the server (`/insights/*`, `/categories/map`; PRD §8.12 "offline: cached last
 * values"). The outbox has no snapshot key for these yet, so the last copy is kept in memory for
 * this app session (as bills do; request to WS3 in the report).
 */
import { unwrap, type components } from '@/core/api';
import { memoryCache, useRemote } from '@/features/spends/data/remote';

type S = components['schemas'];
type MoneyType = {
  current: S['MoneyTypeCard'];
  history: { cycleStart: string; type: S['MoneyTypeKey'] }[];
};
type LastCycle = { cycle: S['Cycle']; summary: S['InsightsSummary'] };

export function useInsightsSummary(cycle?: string) {
  const key = `insights:summary:${cycle ?? 'now'}`;
  return useRemote<S['InsightsSummary']>(
    key,
    (api) => unwrap(api.GET('/insights/summary', { params: { query: cycle ? { cycle } : {} } })),
    memoryCache(key),
  );
}

export function useDayMap() {
  return useRemote<S['DayMap']>(
    'insights:daymap',
    (api) => unwrap(api.GET('/insights/daymap', { params: { query: {} } })),
    memoryCache('insights:daymap'),
  );
}

export function useMoneyType() {
  return useRemote<MoneyType>(
    'insights:money-type',
    (api) => unwrap(api.GET('/insights/money-type')),
    memoryCache('insights:money-type'),
  );
}

export function useReportCard() {
  return useRemote<S['ReportCard']>(
    'insights:report-card',
    (api) => unwrap(api.GET('/insights/report-card', { params: { query: {} } })),
    memoryCache('insights:report-card'),
  );
}

export function useCategoryMap() {
  return useRemote<S['CategoryMap']>(
    'categories:map',
    (api) => unwrap(api.GET('/categories/map')),
    memoryCache('categories:map'),
  );
}

/** The last 3 cycles' plan vs actual, oldest first, for P-Bucket's bars. */
export function useLastCycles() {
  return useRemote<LastCycle[]>(
    'insights:last-cycles',
    async (api) => {
      const { cycles } = await unwrap(api.GET('/cycles'));
      const last = [...cycles].sort((a, b) => (a.start < b.start ? -1 : 1)).slice(-3);
      return Promise.all(
        last.map(async (c) => ({
          cycle: c,
          summary: await unwrap(
            api.GET('/insights/summary', { params: { query: { cycle: c.start } } }),
          ),
        })),
      );
    },
    memoryCache('insights:last-cycles'),
  );
}

/** P-Bucket's Year view: the last 12 tracked cycles by bucket, oldest first (`/insights/year`). */
export function useBucketYear() {
  return useRemote<S['BucketYear']>(
    'insights:year',
    (api) => unwrap(api.GET('/insights/year')),
    memoryCache('insights:year'),
  );
}
