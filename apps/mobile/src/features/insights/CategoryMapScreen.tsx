/**
 * P-CategoryMap (PRD §8.4; categories.md §5): every category with the bucket it counts in. Any
 * category can move to any bucket, from this cycle on; closed cycles keep their map. A move into or
 * out of Lifestyle confirms in words, because it changes the Roll draw. "Reset to default" sends no
 * remaps. Changing the map needs internet (rule 2).
 */
import {
  Loaded,
  Button,
  ChipGroup,
  Screen,
  SkeletonBlock,
  Text,
  haptic,
  ConfirmSheet,
  showToast,
  categoryIcons,
  StatusText,
} from '@paisaroll/ui';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { unwrap } from '@/core/api';
import { useOnline } from '@/core/network/useOnline';
import { useSession } from '@/core/session/SessionProvider';
import { track } from '@/core/telemetry';
import { errorCode } from '@/features/spends/data/remote';

import { useCategoryMap } from './data/insights';
import { BUCKETS, CATEGORIES, remapsFrom, type Bucket, type Category } from './model/insights';
import { INSIGHTS } from './strings';
import { useInsightLabels } from './ui/labels';
import { LinkRow } from './ui/LinkRow';

type Map = Record<Category, Bucket>;

export function CategoryMapScreen() {
  const { t } = useTranslation(INSIGHTS);
  const l = useInsightLabels();
  const { api } = useSession();
  const { state, set, refresh } = useCategoryMap();
  const [draft, setDraft] = useState<Partial<Map>>({});
  const [open, setOpen] = useState<Category | null>(null);
  const [confirming, setConfirming] = useState<{ category: Category; to: Bucket } | null>(null);
  const [resetting, setResetting] = useState(false);
  const [problem, setProblem] = useState<'offline' | 'error' | null>(null);
  const [busy, setBusy] = useState(false);
  const online = useOnline();

  const saved: Partial<Map> =
    state.kind === 'ready'
      ? Object.fromEntries(state.data.categories.map((c) => [c.category, c.bucket]))
      : {};
  const current = { ...saved, ...draft };
  const changed = CATEGORIES.filter((c) => draft[c] !== undefined && draft[c] !== saved[c]);

  async function send(map: Partial<Map>) {
    setBusy(true);
    setProblem(null);
    try {
      const next = await unwrap(api.PUT('/categories/map', { body: { remaps: remapsFrom(map) } }));
      for (const c of CATEGORIES)
        if (saved[c] && map[c] && map[c] !== saved[c])
          track('category_remapped', { category: c, from_bucket: saved[c], to_bucket: map[c] });
      set(next);
      setDraft({});
      setOpen(null);
      showToast(t('map.saved'));
    } catch (e) {
      setProblem(errorCode(e) === 'network' ? 'offline' : 'error');
      haptic('error');
    } finally {
      setBusy(false);
    }
  }

  function save() {
    const lifestyle = changed.find(
      (c) => (saved[c] === 'lifestyle') !== (current[c] === 'lifestyle'),
    );
    if (lifestyle) setConfirming({ category: lifestyle, to: current[lifestyle]! });
    else void send(current);
  }

  return (
    <View style={styles.fill}>
      <Screen edges={['top', 'left', 'right', 'bottom']} testID="category-map">
        <View style={styles.header}>
          <Text variant="title2" accessibilityRole="header" style={styles.flex}>
            {t('map.title')}
          </Text>
          <Button variant="text" label={t('close')} onPress={() => router.back()} />
        </View>
        <Text variant="body" color="text.2">
          {t('map.intro')}
        </Text>
        <Loaded skeleton={state.kind === 'loading' ? <SkeletonBlock height={320} /> : null}>
          {state.kind === 'offline' || state.kind === 'error' ? (
            <>
              <StatusText text={t(state.kind === 'offline' ? 'offline' : 'error')} />
              <Button
                variant="secondary"
                label={t('retry')}
                onPress={refresh}
                testID="category-map-retry"
              />
            </>
          ) : null}
          {state.kind === 'ready'
            ? CATEGORIES.map((c) => {
                const name = l.category(c);
                const bucket = current[c];
                return (
                  <View key={c}>
                    <LinkRow
                      icon={categoryIcons[c]}
                      label={name}
                      a11y={`${t('map.rowA11y', { category: name, bucket: bucket ? l.bucket(bucket) : '' })}. ${t('map.change')}`}
                      expanded={open === c}
                      onPress={() => setOpen(open === c ? null : c)}
                      testID={`category-map-${c}`}
                    >
                      <Text variant="subhead" color="text.2">
                        {bucket ? l.bucket(bucket) : ''}
                      </Text>
                    </LinkRow>
                    {open === c ? (
                      <View style={styles.picker} testID={`category-map-picker-${c}`}>
                        <ChipGroup<Bucket>
                          label={t('map.pick', { category: name })}
                          options={BUCKETS.map((b) => ({ value: b, label: l.bucket(b) }))}
                          value={bucket ?? null}
                          onChange={(b) => setDraft((d) => ({ ...d, [c]: b }))}
                          testID={`category-map-picker-${c}`}
                        />
                      </View>
                    ) : null}
                  </View>
                );
              })
            : null}
          {problem ? (
            <StatusText
              tone="error"
              text={t(problem === 'offline' ? 'map.offline' : 'error')}
              testID="category-map-error"
            />
          ) : null}
          {state.kind === 'ready' ? (
            <>
              <Button
                label={t('map.save')}
                disabled={changed.length === 0 || busy || !online}
                onPress={save}
                testID="category-map-save"
              />
              <Button
                variant="text"
                label={t('map.reset')}
                disabled={busy || !online}
                onPress={() => setResetting(true)}
                testID="category-map-reset"
              />
              {online ? null : (
                <StatusText variant="footnote" color="text.3" text={t('needsInternet')} />
              )}
            </>
          ) : null}
        </Loaded>
      </Screen>
      <ConfirmSheet
        visible={confirming !== null && online}
        title={confirming ? t('map.moveTitle', { category: l.category(confirming.category) }) : ''}
        body={
          confirming
            ? confirming.to === 'lifestyle'
              ? t('map.intoLifestyle', { category: l.category(confirming.category) })
              : t('map.outOfLifestyle', {
                  category: l.category(confirming.category),
                  bucket: l.bucket(confirming.to),
                })
            : ''
        }
        cancelLabel={t('map.cancel')}
        confirmLabel={t('map.move')}
        onCancel={() => setConfirming(null)}
        onConfirm={() => {
          setConfirming(null);
          void send(current);
        }}
        testID="category-map-confirm"
      />
      <ConfirmSheet
        visible={resetting && online}
        title={t('map.resetTitle')}
        body={t('map.resetBody')}
        cancelLabel={t('map.keep')}
        confirmLabel={t('map.resetConfirm')}
        onCancel={() => setResetting(false)}
        onConfirm={() => {
          setResetting(false);
          void send({});
        }}
        testID="category-map-reset-sheet"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  picker: { paddingVertical: 8 },
});
