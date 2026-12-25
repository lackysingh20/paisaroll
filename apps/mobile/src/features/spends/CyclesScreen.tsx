/**
 * P-CyclePicker (PRD §6.12): salary cycles, newest first. This cycle goes back to Spends; a closed
 * one opens its entries read-only. Needs internet.
 */
import { localDate } from '@paisaroll/engine';
import {
  Loaded,
  Button,
  Screen,
  SkeletonBlock,
  Text,
  useTheme,
  StatusText,
  useReflow,
  Pressable,
} from '@paisaroll/ui';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ArtObject } from '@/features/art/ArtObject';
import { emptyArt } from '@/features/art/sources';
import { ApiError, unwrap, type components } from '@/core/api';
import { useSession } from '@/core/session/SessionProvider';
import {
  errorShownOf,
  NETWORK_ERROR,
  useErrorShown,
  type ErrorShown,
} from '@/core/telemetry/screens';

import { istToday } from './model/dates';
import { SPENDS } from './strings';
import { useMore } from './data/pages';
import { useDateLabels } from './ui/labels';
import { MoreRows } from './ui/MoreRows';

type Cycle = components['schemas']['Cycle'];
type State =
  | { kind: 'loading' }
  | { kind: 'ready'; cycles: Cycle[]; nextCursor: string | null }
  | { kind: 'offline' }
  | { kind: 'error'; failure: ErrorShown };

export function CyclesScreen({ now = Date.now }: { now?: () => number }) {
  const { t } = useTranslation(SPENDS);
  const { colors } = useTheme();
  const labels = useDateLabels();
  const reflow = useReflow();
  const { api } = useSession();
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const today = istToday(now());
  // From Insights' Past months (conflict-log 107 C5), a closed cycle opens its monthly read.
  const fromInsights = useLocalSearchParams<{ from?: string }>().from === 'insights';
  useErrorShown(
    state.kind === 'offline' ? NETWORK_ERROR : state.kind === 'error' ? state.failure : null,
  );

  useEffect(() => {
    let active = true;
    unwrap(api.GET('/cycles')).then(
      ({ cycles, nextCursor }) =>
        active && setState({ kind: 'ready', cycles: newestFirst(cycles), nextCursor }),
      (e: unknown) =>
        active &&
        setState(
          e instanceof ApiError && e.code !== 'network'
            ? { kind: 'error', failure: errorShownOf(e) }
            : { kind: 'offline' },
        ),
    );
    return () => {
      active = false;
    };
  }, [api, attempt]);

  const cursor = state.kind === 'ready' ? state.nextCursor : null;
  const { more, loadMore, nearEnd } = useMore(!!cursor, async () => {
    const next = await unwrap(api.GET('/cycles', { params: { query: { cursor: cursor! } } }));
    setState((s) =>
      s.kind === 'ready'
        ? { ...next, kind: 'ready', cycles: newestFirst([...s.cycles, ...next.cycles]) }
        : s,
    );
  });

  return (
    <Screen edges={['top', 'left', 'right', 'bottom']} onNearEnd={nearEnd}>
      <View style={styles.header}>
        <Text variant="title2" accessibilityRole="header" style={styles.flex}>
          {t('cycles.title')}
        </Text>
        <Button variant="text" label={t('form.close')} onPress={() => router.back()} />
      </View>
      <Loaded skeleton={state.kind === 'loading' ? <SkeletonBlock height={200} /> : null}>
        {state.kind === 'offline' || state.kind === 'error' ? (
          <View style={styles.section}>
            <ArtObject source={state.kind === 'offline' ? emptyArt.offline : emptyArt.error} />
            <StatusText text={t(state.kind === 'offline' ? 'cycles.offline' : 'cycles.error')} />
            <Button
              variant="secondary"
              label={t('cycles.retry')}
              onPress={() => {
                setState({ kind: 'loading' });
                setAttempt((a) => a + 1);
              }}
            />
          </View>
        ) : null}
        {state.kind === 'ready' ? (
          <View>
            {state.cycles.map((c) => {
              const open = c.status === 'open';
              const range = labels.cycle(localDate(c.start), localDate(c.end), today);
              const spoken = labels.spoken.cycle(localDate(c.start), localDate(c.end), today);
              const status = t(open ? 'cycles.current' : 'cycles.closed');
              return (
                <Pressable
                  key={c.start}
                  accessibilityRole="button"
                  accessibilityLabel={`${spoken}, ${status}`}
                  onPress={() =>
                    open
                      ? router.back()
                      : router.push(
                          fromInsights
                            ? `/monthly-read?cycle=${c.start}&from=insights`
                            : `/entries?cycle=${c.start}`,
                        )
                  }
                  style={({ pressed }) => [
                    styles.row,
                    reflow.row,
                    {
                      borderBottomColor: colors['border.subtle'],
                      backgroundColor: pressed ? colors.tint : 'transparent',
                    },
                  ]}
                  testID={`cycle-${c.start}`}
                >
                  <Text variant="headline" style={reflow.main}>
                    {range}
                  </Text>
                  <Text variant="subhead" color="text.2">
                    {status}
                  </Text>
                </Pressable>
              );
            })}
            {state.cycles.length <= 1 ? (
              <Text variant="body" color="text.2" style={styles.empty}>
                {t('cycles.empty')}
              </Text>
            ) : null}
          </View>
        ) : null}
      </Loaded>
      <MoreRows
        more={more}
        loadMore={loadMore}
        words={{
          offline: t('cycles.offline'),
          error: t('cycles.error'),
          retry: t('cycles.retry'),
        }}
        testID="cycles-more"
      />
    </Screen>
  );
}

const newestFirst = (cycles: Cycle[]) => [...cycles].sort((a, b) => (a.start < b.start ? 1 : -1));

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  section: { gap: 8 },
  row: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  empty: { paddingTop: 16 },
});
