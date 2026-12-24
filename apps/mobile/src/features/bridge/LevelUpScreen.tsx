/**
 * P-LevelUp (PRD §4.9; screens.md `/level-up`, full-screen): in the order of direction-ac.md
 * §3.4: "You're now {identity}", the new arcs fill, the closed ring glows, the tick draws in with one
 * success haptic, then the tagline and See what's next. See what's next → P-Level;
 * Done → back. Never for a level-down (I08 instead): a non-rise closes straight away. Once per change:
 * each assessment it was shown for is remembered on this phone, and a second visit goes home. The
 * monthly read names the assessment whose rise it reports (`assessment`), which may not be the latest.
 */
import { IDENTITIES, IDENTITY_KEYS } from '@paisaroll/engine';
import {
  Loaded,
  Button,
  haptic,
  Heading,
  type HeadingRef,
  MoneyRings,
  Screen,
  SkeletonBlock,
  Text,
  useMotionValue,
} from '@paisaroll/ui';
import { Redirect, router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AccessibilityInfo,
  Animated,
  AppState,
  findNodeHandle,
  StyleSheet,
  View,
} from 'react-native';

import { useSession } from '@/core/session/SessionProvider';
import type { ClientEventValues } from '@/core/telemetry/events';
import { currentScreenId, useShownEvent } from '@/core/telemetry/screens';
import { ArtObject } from '@/features/art/ArtObject';
import { identityArt } from '@/features/art/sources';
import { levelUpShown, markLevelUpSeen } from '@/features/home/model/prompts';
import { HOME } from '@/features/home/strings';
import { useRemote } from '@/features/spends/data/remote';
import { useInviteSheet } from '@/features/you/InviteSheet';

import { loadAssessment } from './assessment';

const FADE = { duration: 'medium', easing: 'standard' } as const;
const AWAY = ['background', 'inactive'];

type Identity = (typeof IDENTITY_KEYS)[number];

/** events.md §4.2 `level_up_viewed`. */
const SOURCES: Record<string, ClientEventValues['level_up_viewed']['source']> = {
  'P-Deposit': 'deposit',
  'P-PlanInputs': 'inputs',
  'P-MonthlyRead': 'monthly_read',
};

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

  const focused = useIsFocused();
  const [done, setDone] = useState(false);
  const heading = useMotionValue(1, {
    from: 0,
    duration: 'long',
    easing: 'emphasizedDecelerate',
    reduced: FADE,
  });
  const after = useMotionValue(done ? 1 : 0, { ...FADE, reduced: FADE });
  /** The tick is drawn: exactly one success haptic for the moment (plan §5.5), if anyone is there. */
  const finish = () => {
    setDone(true);
    if (focused && !AWAY.includes(AppState.currentState ?? 'active')) haptic('celebrate');
  };

  // Start on the words, not on the picture above them (accessibility.md §3.4).
  const words = useRef<HeadingRef>(null);
  useEffect(() => {
    const node = words.current && findNodeHandle(words.current);
    if (node) AccessibilityInfo.setAccessibilityFocus(node);
  }, []);

  // The screen it opened from: this one's own ID isn't recorded yet (useScreenViews).
  const [source] = useState(() => SOURCES[currentScreenId() ?? '']);
  useShownEvent('level_up_viewed', already ? null : { from, to, ...(source ? { source } : {}) });

  // Remember it was shown.
  useEffect(() => {
    if (already) return;
    if (userId) {
      markLevelUpSeen(userId, riseId);
      markLevelUpSeen(userId, latestId); // the level shown is the latest one's
    }
  }, [already, userId, riseId, latestId]);

  if (already) return <Redirect href="/" />;

  const title = t('levelUp.title', { identity: identity.name });
  return (
    <Screen edges={['top', 'bottom', 'left', 'right']} testID="level-up">
      <View style={styles.body}>
        <View style={styles.center}>
          <MoneyRings
            stage={to}
            levelUpFrom={from}
            size="lg"
            onLevelUpEnd={finish}
            paused={!focused}
            a11yLabel={title}
            testID="level-up-scene"
          />
        </View>
        <Animated.View style={{ opacity: heading }}>
          <Text variant="caption" color="text.2" style={styles.overline}>
            {t('levelUp.overline')}
          </Text>
          <Heading ref={words} variant="title1" text={title} testID="level-up-title" />
        </Animated.View>
        <Animated.View style={[styles.after, { opacity: after }]} testID="level-up-after">
          <Text variant="title3" color="text.2">
            {identity.line}
          </Text>
          <View style={styles.center}>
            <ArtObject source={identityArt[to]} size="identity" />
          </View>
        </Animated.View>
      </View>
      {/* Done is there from the start, so there is always a way out. */}
      <Animated.View
        style={{ opacity: after }}
        accessibilityElementsHidden={!done}
        importantForAccessibility={done ? 'auto' : 'no-hide-descendants'}
      >
        <Button
          label={t('levelUp.seeNext')}
          onPress={() => router.replace('/level')}
          testID="level-up-next"
        />
      </Animated.View>
      <Button
        variant="secondary"
        label={t('levelUp.done')}
        onPress={() => invite.offer(close)}
        testID="level-up-done"
      />
      {/* Conflict-log 107 F4: the identity share card, from the saved assessment. */}
      <Button
        variant="text"
        label={t('levelUp.share')}
        onPress={() => router.push('/share/identity?from=assessment')}
        testID="level-up-share"
      />
      {invite.sheet}
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1, gap: 16, justifyContent: 'center' },
  center: { alignItems: 'center' },
  overline: { textTransform: 'uppercase' },
  after: { gap: 16 },
});
