/**
 * P-LevelUp (PRD §4.9; screens.md `/level-up`, full-screen): the planks build from the old stage to
 * the new one, "You're now {identity}" and the tagline, one success haptic. See what's next → P-Level;
 * Done → back. Never for a level-down (I08 instead): a non-rise closes straight away. Once per change:
 * each assessment it was shown for is remembered on this phone, and a second visit goes home. The
 * monthly read names the assessment whose rise it reports (`assessment`), which may not be the latest.
 */
import { IDENTITIES, IDENTITY_KEYS } from '@paisaroll/engine';
import { Loaded, Button, haptic, Screen, SkeletonBlock, Text } from '@paisaroll/ui';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useSession } from '@/core/session/SessionProvider';
import { ArtObject } from '@/features/art/ArtObject';
import { identityArt } from '@/features/art/sources';
import { levelUpShown, markLevelUpSeen } from '@/features/home/model/prompts';
import { HOME } from '@/features/home/strings';
import { useRemote } from '@/features/spends/data/remote';
import { useInviteSheet } from '@/features/you/InviteSheet';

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
  const params = useLocalSearchParams<{ from?: string; assessment?: string }>();
  const { state } = useRemote('levelup:assessment', loadAssessment);
  const a = state.kind === 'ready' ? state.data : null;
  const from = isIdentity(params.from)
    ? params.from
    : ((a?.previousIdentity as Identity | null | undefined) ?? null);
  const rose = a && from ? IDENTITY_KEYS.indexOf(a.identity) > IDENTITY_KEYS.indexOf(from) : false;

  return (
    <Loaded
      fill
      skeleton={
        state.kind === 'loading' || state.kind === 'signedOut' ? (
          <Screen edges={['top', 'bottom', 'left', 'right']}>
            <SkeletonBlock height={320} />
          </Screen>
        ) : null
      }
    >
      {!a || !from || !rose ? (
        <Redirect href="/" />
      ) : (
        <LevelUp from={from} to={a.identity} latestId={a.id} riseId={params.assessment ?? a.id} />
      )}
    </Loaded>
  );
}

function LevelUp({
  from,
  to,
  latestId,
  riseId,
}: {
  from: Identity;
  to: Identity;
  latestId: string;
  /** The assessment whose rise this is. */
  riseId: string;
}) {
  const { t } = useTranslation(HOME);
  const { userId } = useSession();
  // Read once when the moment opens, so marking it seen below doesn't close it mid-view.
  const [already] = useState(() => !!userId && levelUpShown(userId, riseId));
  const identity = IDENTITIES[to];
  const invite = useInviteSheet('level_up');

  // Exactly one success haptic for the moment (plan §5.5), and remember it was shown.
  useEffect(() => {
    if (already) return;
    if (userId) {
      markLevelUpSeen(userId, riseId);
      markLevelUpSeen(userId, latestId); // the level shown is the latest one's
    }
    haptic('celebrate');
  }, [already, userId, riseId, latestId]);

  if (already) return <Redirect href="/" />;

  const title = t('levelUp.title', { identity: identity.name });
  return (
    <Screen edges={['top', 'bottom', 'left', 'right']} testID="level-up">
      <View style={styles.body}>
        <BridgeScene
          stage={to}
          from={from}
          highlightNext
          a11yLabel={title}
          testID="level-up-scene"
        />
        <Text variant="title1" accessibilityRole="header" testID="level-up-title">
          {title}
        </Text>
        <Text variant="title3" color="text.2">
          {identity.line}
        </Text>
        <View style={styles.art}>
          <ArtObject source={identityArt[to]} size="identity" />
        </View>
      </View>
      <Button label={t('levelUp.seeNext')} onPress={() => router.replace('/level')} />
      <Button
        variant="secondary"
        label={t('levelUp.done')}
        onPress={() => invite.offer(close)}
        testID="level-up-done"
      />
      {invite.sheet}
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1, gap: 16, justifyContent: 'center' },
  art: { alignItems: 'center' },
});
