/**
 * P-LevelUp (PRD §4.9; screens.md `/level-up`, full-screen): the planks build from the old stage to
 * the new one, "You're now {identity}" and the tagline, one success haptic. See what's next → P-Level;
 * Done → back. Never for a level-down (I08 instead): a non-rise closes straight away.
 */
import { IDENTITIES, IDENTITY_KEYS } from '@paisaroll/engine';
import { Button, haptic, Screen, SkeletonBlock, Text } from '@paisaroll/ui';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { HOME } from '@/features/home/strings';
import { useRemote } from '@/features/spends/data/remote';

import { loadAssessment } from './assessment';
import { BridgeScene } from './BridgeScene';

type Identity = (typeof IDENTITY_KEYS)[number];

function close() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

const isIdentity = (s: string | undefined): s is Identity =>
  (IDENTITY_KEYS as readonly string[]).includes(s ?? '');

export function LevelUpScreen() {
  const params = useLocalSearchParams<{ from?: string }>();
  const { state } = useRemote('levelup:assessment', loadAssessment);
  const a = state.kind === 'ready' ? state.data : null;
  const from = isIdentity(params.from)
    ? params.from
    : ((a?.previousIdentity as Identity | null | undefined) ?? null);
  const rose = a && from ? IDENTITY_KEYS.indexOf(a.identity) > IDENTITY_KEYS.indexOf(from) : false;

  if (state.kind === 'loading' || state.kind === 'signedOut')
    return (
      <Screen edges={['top', 'bottom', 'left', 'right']}>
        <SkeletonBlock height={320} />
      </Screen>
    );
  if (!a || !from || !rose) return <Redirect href="/" />;
  return <LevelUp from={from} to={a.identity} />;
}

function LevelUp({ from, to }: { from: Identity; to: Identity }) {
  const { t } = useTranslation(HOME);
  const identity = IDENTITIES[to];

  // Exactly one success haptic for the moment (plan §5.5).
  useEffect(() => {
    haptic('celebrate');
  }, []);

  const title = t('levelUp.title', { identity: identity.name });
  return (
    <Screen edges={['top', 'bottom', 'left', 'right']} testID="level-up">
      <View style={styles.body}>
        <BridgeScene stage={to} from={from} a11yLabel={title} testID="level-up-scene" />
        <Text variant="title1" accessibilityRole="header" testID="level-up-title">
          {title}
        </Text>
        <Text variant="title3" color="text.2">
          {identity.line}
        </Text>
      </View>
      <Button label={t('levelUp.seeNext')} onPress={() => router.replace('/level')} />
      <Button variant="secondary" label={t('levelUp.done')} onPress={close} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1, gap: 16, justifyContent: 'center' },
});
