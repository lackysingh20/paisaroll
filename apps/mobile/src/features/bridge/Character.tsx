/**
 * The young man who builds the bridge (art-direction.md §3.1), drawn in code: lavender shirt, friendly
 * simple features. He breathes once, over 2 s, and then stands still; Reduce Motion or `paused`: still.
 * He is his own component so that the commissioned rig, or the site's mascot, can replace him. The
 * moods are the rig's (`CharacterVM`, §6.1). PROPOSED: how he and each mood are drawn. Decoration: the
 * words are beside him, so screen readers skip him.
 */
import { useTheme } from '@paisaroll/ui';
import { StyleSheet, View, type DimensionValue } from 'react-native';
import Animated, { Easing, useAnimatedStyle } from 'react-native-reanimated';
import Svg, { Circle, Ellipse, G, Path } from 'react-native-svg';

import { useProgress, useMayMove } from './scene-motion';
import { scenePalette, type ScenePalette } from './scene-palette';

export type CharacterMood = 'idle' | 'happy' | 'thinking' | 'proud';

/** Width over height. His feet touch the bottom edge. */
export const CHARACTER_ASPECT = 0.6;
const VIEW_BOX = '0 0 60 100';
export const BREATH_MS = 2000;
const BREATH = { duration: BREATH_MS, easing: Easing.linear }; // the breath itself is a wave
/** How far a breath lifts him, as a share of his height. */
const BREATH_RISE = 1.8;

export interface CharacterProps {
  mood?: CharacterMood;
  /** The height follows (`CHARACTER_ASPECT`). */
  width?: DimensionValue;
  /** Holds him still while he can't be seen, e.g. while his screen isn't focused. */
  paused?: boolean;
  testID?: string;
}

export function Character({
  mood = 'idle',
  width = '100%',
  paused = false,
  testID,
}: CharacterProps) {
  const { scheme } = useTheme();
  const c = scenePalette[scheme];
  const progress = useProgress(useMayMove(paused), BREATH);
  const breath = useAnimatedStyle(() => {
    const lift = (1 - Math.cos(2 * Math.PI * progress.get())) / 2;
    return { transform: [{ translateY: `${-BREATH_RISE * lift}%` }] };
  });
  return (
    <View
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={{ width, aspectRatio: CHARACTER_ASPECT }}
      testID={testID}
    >
      <Svg width="100%" height="100%" viewBox={VIEW_BOX}>
        <Legs c={c} />
      </Svg>
      <Animated.View style={[StyleSheet.absoluteFill, breath]} testID="character-breath">
        <Svg width="100%" height="100%" viewBox={VIEW_BOX}>
          <Torso c={c} />
          <Head c={c} mood={mood} />
          <Arms c={c} mood={mood} />
        </Svg>
      </Animated.View>
    </View>
  );
}

function Legs({ c }: { c: ScenePalette }) {
  return (
    <G stroke={c.outline} strokeWidth={1.4} strokeLinejoin="round">
      <Path d="M21 62 L20.5 93 H28.5 L30 72 L31.5 93 H39.5 L39 62 Z" fill={c.trousers} />
      <Path d="M17 99.2 C16.6 94.6 19 92.6 22.4 92.6 H28.8 V99.2 Z" fill={c.shoe} />
      <Path d="M31.2 99.2 V92.6 H37.6 C41 92.6 43.4 94.6 43 99.2 Z" fill={c.shoe} />
    </G>
  );
}

function Torso({ c }: { c: ScenePalette }) {
  return (
    <G strokeLinejoin="round">
      <Path d="M26 34 H34 V42 H26 Z" fill={c.skinShade} />
      <Path
        d="M25.5 39.5 C20 40.4 17.6 43 17.8 48 L19.4 67 C26 69.4 34 69.4 40.6 67 L42.2 48 C42.4 43 40 40.4 34.5 39.5 L30 44 Z"
        fill={c.shirt}
        stroke={c.outline}
        strokeWidth={1.4}
      />
      <Path
        d="M36.6 42 C38.6 50 38.4 60 36.8 67.6 L40.2 66.6 L41.6 48 C41.6 44.4 40 42.6 36.6 42 Z"
        fill={c.shirtShade}
      />
      <Path d="M30 44 V68" stroke={c.shirtShade} strokeWidth={1.2} />
    </G>
  );
}

function Head({ c, mood }: { c: ScenePalette; mood: CharacterMood }) {
  // Thinking: he looks up and ahead. It is a calm face, never a worried one (§3.1).
  const look = mood === 'thinking' ? { x: 1.4, y: -1.2 } : { x: 0.4, y: 0 };
  return (
    <G strokeLinejoin="round" strokeLinecap="round">
      <Circle cx={15.6} cy={24} r={3} fill={c.skinShade} stroke={c.outline} strokeWidth={1.2} />
      <Circle cx={44.4} cy={24} r={3} fill={c.skin} stroke={c.outline} strokeWidth={1.2} />
      <Path
        d="M16 20 C16 9 22 6 30 6 C38 6 44 9 44 20 C44 31 38.6 37.4 30 37.4 C21.4 37.4 16 31 16 20 Z"
        fill={c.skin}
        stroke={c.outline}
        strokeWidth={1.4}
      />
      <Path
        d="M14.8 21 C12.6 9.6 19 2 30.6 2 C41.6 2 47 9 45.2 21 C43.4 18.6 42.6 16.4 42.2 13.8 C35.6 15.4 26.6 14.8 21.4 11.6 C19.8 15.6 17.6 18.6 14.8 21 Z"
        fill={c.hair}
        stroke={c.outline}
        strokeWidth={1.4}
      />
      {mood === 'happy' || mood === 'proud' ? (
        <Path
          d="M21.8 24.4 C22.8 22.4 25.2 22.4 26.2 24.4 M34.6 24.4 C35.6 22.4 38 22.4 39 24.4"
          stroke={c.outline}
          strokeWidth={1.7}
          fill="none"
        />
      ) : (
        <>
          <Ellipse cx={24 + look.x} cy={23.8 + look.y} rx={1.7} ry={2.2} fill={c.outline} />
          <Ellipse cx={36.4 + look.x} cy={23.8 + look.y} rx={1.7} ry={2.2} fill={c.outline} />
        </>
      )}
      <Path
        d={
          mood === 'thinking'
            ? 'M21.4 18.8 Q23.8 17.6 26.2 18.6 M34.8 17.4 Q37.2 15.8 39.6 17'
            : 'M21.4 19 Q23.8 17.6 26.2 18.8 M34.4 18.8 Q36.8 17.6 39.2 19'
        }
        stroke={c.hair}
        strokeWidth={1.6}
      />
      <Path
        d={
          mood === 'happy'
            ? 'M25 29 C27 33.6 33.4 33.6 35.4 29 Z'
            : mood === 'thinking'
              ? 'M27.8 31.4 C29.6 32 31.6 31.8 33.2 30.8'
              : 'M25.8 29.8 C28 32.4 32.6 32.4 34.8 29.8'
        }
        fill={mood === 'happy' ? c.pale : 'none'}
        stroke={c.outline}
        strokeWidth={1.4}
      />
    </G>
  );
}

/** Shoulder, elbow and hand of each arm: left, then right. */
const ARMS: Record<CharacterMood, [string, string]> = {
  idle: ['M19.6 46 L15.8 55 L16.6 64', 'M40.4 46 L44.2 55 L43.4 64'],
  // One arm up, in a small cheer.
  happy: ['M19.6 46 L15.8 55 L16.6 64', 'M40.4 46 L49.6 42 L53 31'],
  // A hand at the chin.
  thinking: ['M19.6 46 L16.6 56 L25.6 59.6', 'M40.4 46 L43.6 54.6 L35.4 40.6'],
  // Both hands on the hips.
  proud: ['M19.6 46 L10.8 54.4 L18.6 62.6', 'M40.4 46 L49.2 54.4 L41.4 62.6'],
};

function Arms({ c, mood }: { c: ScenePalette; mood: CharacterMood }) {
  return ARMS[mood].map((d) => {
    const [x, y] = d.slice(d.lastIndexOf('L') + 1).split(' ');
    return (
      <G key={d} fill="none" strokeLinecap="round" strokeLinejoin="round">
        <Path d={d} stroke={c.outline} strokeWidth={8.6} />
        <Path d={d} stroke={c.shirt} strokeWidth={6} />
        <Circle cx={x} cy={y} r={3.7} fill={c.skin} stroke={c.outline} strokeWidth={1.2} />
      </G>
    );
  });
}
