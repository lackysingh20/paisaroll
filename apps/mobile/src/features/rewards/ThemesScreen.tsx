/**
 * P-Themes (PRD §9.4): Classic (free, default) and the Wrap themes for coins, bought once and kept.
 * Owned themes show Use; others Buy through a ConfirmSheet "Use 50 coins for {theme}?". Buying and
 * choosing need internet. Not built: the monthly-read card preview (the Wrap art, art-direction.md
 * A6, isn't drawn yet).
 */
import {
  Loaded,
  Button,
  Card,
  Screen,
  SkeletonBlock,
  Text,
  Disclaimer,
  BottomSheet,
  showToast,
  StatusText,
} from '@paisaroll/ui';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ArtObject } from '@/features/art/ArtObject';
import { emptyArt } from '@/features/art/sources';
import { ApiError, unwrap } from '@/core/api';
import { useSession } from '@/core/session/SessionProvider';
import { track } from '@/core/telemetry';
import { errorCode, newIdempotencyKey } from '@/features/spends/data/remote';

import { useThemes } from './data/rewards';
import { coinsNeeded, type Theme, type ThemeKey } from './model/rewards';
import { REWARDS } from './strings';

export function ThemesScreen() {
  const { t } = useTranslation(REWARDS);
  const { api } = useSession();
  const { state, refresh, set } = useThemes();
  const [buying, setBuying] = useState<Theme | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const attempt = useRef<{ theme: ThemeKey; key: string } | null>(null);
  const data = state.kind === 'ready' ? state.data : null;
  const offline = state.kind === 'ready' && state.offline;
  const name = (k: ThemeKey) => t(`themes.names.${k}`);

  function fail(e: unknown) {
    const code = errorCode(e);
    setProblem(
      code === 'network'
        ? t('needsInternet')
        : code === 'theme_owned'
          ? t('themes.owned409')
          : e instanceof ApiError && e.message
            ? e.message
            : t('error'),
    );
  }

  async function buy(theme: Theme) {
    if (!data) return;
    if (attempt.current?.theme !== theme.theme)
      attempt.current = { theme: theme.theme, key: newIdempotencyKey() };
    setBusy(true);
    setProblem(null);
    try {
      const res = await unwrap(
        api.POST('/themes/{theme}/purchase', {
          params: {
            path: { theme: theme.theme },
            header: { 'idempotency-key': attempt.current.key },
          },
        }),
      );
      attempt.current = null;
      set({ themes: res.themes, coins: res.coins });
      setBuying(null);
      showToast(t('themes.bought', { theme: name(theme.theme) }));
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }

  async function use(theme: Theme) {
    if (!data) return;
    setProblem(null);
    try {
      const res = await unwrap(api.PUT('/themes/selected', { body: { theme: theme.theme } }));
      track('theme_applied', { theme_code: theme.theme });
      set({ ...data, themes: res.themes });
      showToast(t('themes.selected', { theme: name(theme.theme) }));
    } catch (e) {
      fail(e);
    }
  }

  return (
    <View style={styles.fill}>
      <Screen edges={['top', 'left', 'right', 'bottom']}>
        <View style={styles.header}>
          <Text variant="title2" accessibilityRole="header" style={styles.flex}>
            {t('themes.title')}
          </Text>
          <Button
            variant="text"
            label={t('close')}
            onPress={() => router.back()}
            testID="rewards-themes-close"
          />
        </View>
        <Loaded skeleton={state.kind === 'loading' ? <SkeletonBlock height={160} /> : null}>
          {state.kind === 'offline' || state.kind === 'error' ? (
            <View style={styles.section}>
              <ArtObject source={state.kind === 'offline' ? emptyArt.offline : emptyArt.error} />
              <StatusText text={t(state.kind === 'offline' ? 'offlineNoCopy' : 'error')} />
              <Button
                variant="secondary"
                label={t('retry')}
                onPress={refresh}
                testID="rewards-themes-retry"
              />
            </View>
          ) : null}
          {data ? (
            <View style={styles.section}>
              <Text variant="body" color="text.2">
                {t('themes.body')}
              </Text>
              {offline ? <StatusText color="text.2" text={t('offlineList')} /> : null}
              {problem && !buying ? <StatusText tone="error" text={problem} /> : null}
              {data.themes.map((theme) => {
                const status = theme.selected
                  ? t('themes.inUse')
                  : theme.owned
                    ? t('themes.owned')
                    : theme.priceCoins === 0
                      ? t('themes.free')
                      : t('use.cost', { count: theme.priceCoins });
                const more = theme.owned ? 0 : coinsNeeded(theme.priceCoins, data.coins.balance);
                return (
                  <Card key={theme.theme} style={styles.card}>
                    <View
                      accessible
                      accessibilityLabel={t('themes.rowA11y', {
                        name: name(theme.theme),
                        state: status,
                      })}
                      testID={`rewards-theme-${theme.theme}`}
                    >
                      <Text variant="headline">{name(theme.theme)}</Text>
                      <Text variant="subhead" color="text.2">
                        {status}
                      </Text>
                    </View>
                    {more > 0 ? (
                      <Text variant="subhead" color="text.2">
                        {t('use.needMore', { count: more })}
                      </Text>
                    ) : null}
                    {theme.owned && !theme.selected ? (
                      <Button
                        variant="secondary"
                        label={t('themes.use')}
                        accessibilityLabel={t('use.useNamed', { name: name(theme.theme) })}
                        disabled={offline}
                        onPress={() => void use(theme)}
                        testID={`rewards-theme-use-${theme.theme}`}
                      />
                    ) : null}
                    {!theme.owned ? (
                      <Button
                        variant="secondary"
                        label={t('themes.buy')}
                        accessibilityLabel={t('use.buyNamed', { name: name(theme.theme) })}
                        disabled={offline || more > 0}
                        onPress={() => {
                          setProblem(null);
                          setBuying(theme);
                        }}
                        testID={`rewards-theme-buy-${theme.theme}`}
                      />
                    ) : null}
                  </Card>
                );
              })}
              {offline ? (
                <StatusText variant="footnote" color="text.3" text={t('needsInternet')} />
              ) : null}
              <Disclaimer text={t('disclaimer')} />
            </View>
          ) : null}
        </Loaded>
      </Screen>
      <BottomSheet
        visible={buying !== null}
        onClose={() => setBuying(null)}
        testID="rewards-theme-sheet"
      >
        {buying ? (
          <>
            <Text variant="title2" accessibilityRole="header">
              {t('themes.confirmTitle', { count: buying.priceCoins, theme: name(buying.theme) })}
            </Text>
            <Text variant="body">{t('themes.confirmBody')}</Text>
            {problem ? <StatusText tone="error" text={problem} /> : null}
            <Button
              label={t('themes.confirm', { count: buying.priceCoins })}
              disabled={busy || offline}
              onPress={() => void buy(buying)}
              testID="rewards-theme-confirm"
            />
            {offline ? (
              <StatusText variant="footnote" color="text.3" text={t('needsInternet')} />
            ) : null}
            <Button
              variant="text"
              label={t('themes.cancel')}
              onPress={() => setBuying(null)}
              testID="rewards-theme-cancel"
            />
          </>
        ) : null}
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  section: { gap: 16 },
  card: { gap: 8 },
});
