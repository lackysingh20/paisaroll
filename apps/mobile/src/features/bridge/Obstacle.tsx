/**
 * The one thing in the way (art-direction.md §3.3): a small prop past the next gap, one simple shape
 * each. PROPOSED: how they are drawn. The first-aid box has a heart, never a cross (§2.4). When the
 * obstacle changes, the old prop fades out as the new one fades in (motion-haptics.md §6.3); Reduce
 * Motion, or out of sight: it changes at once.
 */
import { durations, easings } from '@paisaroll/design-tokens';
import type { ObstacleKey } from '@paisaroll/engine';
import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle } from 'react-native-reanimated';
import Svg, { Ellipse, G, Path, Rect } from 'react-native-svg';

import { useProgress } from './scene-motion';
import type { ScenePalette } from './scene-palette';

const FADE = { duration: durations.medium, easing: Easing.bezier(...easings.standard) };

const PROPS: Record<ObstacleKey, (c: ScenePalette) => ReactNode> = {
  // A short stack of planks.
  deficit: (c) => (
    <>
      <Rect x={5} y={32} width={30} height={7} rx={1.5} fill={c.woodSide} />
      <Rect x={8} y={25} width={28} height={7} rx={1.5} fill={c.woodTop} />
      <Rect x={4} y={18} width={29} height={7} rx={1.5} fill={c.woodSide} />
    </>
  ),
  // Two crates.
  essentials: (c) => (
    <>
      <Path d="M3 21 H23 V39 H3 Z M3 27 H23 M3 33 H23" fill={c.woodTop} />
      <Path d="M17 5 H35 V21 H17 Z M17 10.4 H35 M17 15.8 H35" fill={c.woodSide} />
      <Path d="M23 21 H37 V39 H23 Z M23 27 H37 M23 33 H37" fill={c.woodSide} />
    </>
  ),
  // A sack, tied at the neck.
  debt: (c) => (
    <>
      <Path
        d="M15 13 C6 18 3 27 5 34 C6 38 9 39 20 39 C31 39 34 38 35 34 C37 27 34 18 25 13 Z"
        fill={c.cloth}
      />
      <Path d="M15 13 L11.6 5.6 C16 8 24 8 28.4 5.6 L25 13 Z" fill={c.cloth} />
      <Path d="M14 13.4 H26" stroke={c.clothShade} strokeWidth={3.2} />
      <Path d="M12 24 C10.6 27 10.6 30 11.4 32.6" fill="none" stroke={c.clothShade} />
    </>
  ),
  // A first-aid box, with a heart.
  health: (c) => (
    <>
      <Path d="M14 14 V9 H26 V14" fill="none" strokeWidth={2.6} />
      <Rect x={3} y={14} width={34} height={25} rx={4} fill={c.pale} />
      <Path d="M3 21 H37" />
      <Path
        d="M20 35 C13 30.6 13.4 24.6 17 24.6 C18.6 24.6 19.6 25.6 20 26.8 C20.4 25.6 21.4 24.6 23 24.6 C26.6 24.6 27 30.6 20 35 Z"
        fill={c.accent}
      />
    </>
  ),
  // A closed umbrella, stood on its tip.
  term: (c) => (
    <>
      <Path d="M20 12 V6 C20 1.6 27 1.6 27 6.4" fill="none" strokeWidth={2.4} />
      <Path
        d="M20 9 C12.6 14 10.4 21 11.4 26.6 L20 39 L28.6 26.6 C29.6 21 27.4 14 20 9 Z"
        fill={c.accent}
      />
      <Path d="M20 9 L16.4 26.6 L20 39 L23.6 26.6 Z" fill={c.shirt} />
      <Path d="M12 26.6 H28" stroke={c.shirtShade} strokeWidth={2.4} />
    </>
  ),
  // A coil of rope with a loose end.
  emergency: (c) => (
    <>
      <Path d="M31 36.6 C36 39.4 38 36 38.4 31.6" fill="none" strokeWidth={5} />
      <Path d="M31 36.6 C36 39.4 38 36 38.4 31.6" fill="none" stroke={c.cloth} strokeWidth={2.6} />
      <Ellipse cx={19} cy={33} rx={16} ry={6} fill={c.clothShade} />
      <Ellipse cx={19} cy={28} rx={15} ry={6} fill={c.cloth} />
      <Ellipse cx={19} cy={23} rx={14} ry={6} fill={c.clothShade} />
      <Ellipse cx={19} cy={18.4} rx={13} ry={5.6} fill={c.cloth} />
      <Path
        d="M8 36.4 L11 32.6 M16 38 L19 34 M25 37.4 L28 33.4 M10 27 L13 23.6 M19 28 L22 24 M27 26.4 L30 22.8"
        strokeWidth={0.9}
      />
      <Ellipse cx={19} cy={18} rx={6} ry={2.4} fill={c.trunk} />
    </>
  ),
  // A sapling in a pot.
  investing: (c) => (
    <>
      <Path d="M20 25 V12" fill="none" stroke={c.trunk} strokeWidth={2.4} />
      <Path d="M20 17 C12 17.6 8.4 13 8.6 7 C15.4 6.4 20 10 20 17 Z" fill={c.leaf} />
      <Path d="M20 13.4 C20 6.6 24.6 2.8 31.4 3.4 C31.6 9.6 27.6 13.8 20 13.4 Z" fill={c.leaf} />
      <Path d="M11 28 H29 L26.6 39 H13.4 Z" fill={c.pot} />
      <Rect x={9} y={23.6} width={22} height={5.6} rx={1.6} fill={c.pot} />
    </>
  ),
  // Parcels with ribbon.
  lifestyle: (c) => (
    <>
      <Rect x={3} y={20} width={24} height={19} rx={2} fill={c.accent} />
      <Path d="M15 20 V39" stroke={c.pale} strokeWidth={3} />
      <Rect x={27} y={26} width={11} height={13} rx={2} fill={c.cloth} />
      <Rect x={8} y={8} width={17} height={12} rx={2} fill={c.shirt} />
      <Path d="M8 14 H25" stroke={c.accent} strokeWidth={2.6} />
    </>
  ),
  // A signpost pointing both ways.
  unplanned: (c) => (
    <>
      <Rect x={18} y={4} width={4.4} height={35} rx={1.4} fill={c.woodSide} />
      <Path d="M12 7 H33 L38 12 L33 17 H12 Z" fill={c.woodTop} />
      <Path d="M28 19 H8 L3 24 L8 29 H28 Z" fill={c.woodTop} />
    </>
  ),
};

export interface ObstacleProps {
  obstacle: ObstacleKey | null;
  colors: ScenePalette;
  /** From `useMayMove`. */
  move: boolean | null;
  style: StyleProp<ViewStyle>;
}

export function Obstacle({ obstacle, colors, move, style }: ObstacleProps) {
  const [shown, setShown] = useState({ now: obstacle, old: null as ObstacleKey | null, turn: 0 });
  if (obstacle !== shown.now) setShown({ now: obstacle, old: shown.now, turn: shown.turn + 1 });
  const { now, old, turn } = shown;
  useEffect(() => {
    if (turn === 0) return;
    const gone = setTimeout(() => setShown((s) => ({ ...s, old: null })), FADE.duration);
    return () => clearTimeout(gone);
  }, [turn]);
  const layer = { colors, move, style };
  return (
    <>
      {old && move ? <Prop key={`${turn - 1}`} {...layer} obstacle={old} fade="out" /> : null}
      {now ? (
        <Prop key={`${turn}`} {...layer} obstacle={now} fade={turn > 0 ? 'in' : 'none'} />
      ) : null}
    </>
  );
}

function Prop({
  obstacle,
  colors: c,
  move,
  style,
  fade,
}: ObstacleProps & { obstacle: ObstacleKey; fade: 'in' | 'out' | 'none' }) {
  return fade === 'none' ? (
    <Animated.View style={[style, styles.shown]} testID={`obstacle-${obstacle}`}>
      <Drawing obstacle={obstacle} c={c} />
    </Animated.View>
  ) : (
    <Fading
      key={fade}
      move={move}
      out={fade === 'out'}
      style={style}
      testID={`obstacle-${obstacle}`}
    >
      <Drawing obstacle={obstacle} c={c} />
    </Fading>
  );
}

function Fading({
  move,
  out,
  style,
  testID,
  children,
}: Pick<ObstacleProps, 'move' | 'style'> & { out: boolean; testID: string; children: ReactNode }) {
  const progress = useProgress(move, FADE);
  const opacity = useAnimatedStyle(() => {
    return { opacity: out ? 1 - progress.get() : progress.get() };
  });
  return (
    <Animated.View style={[style, opacity]} testID={testID}>
      {children}
    </Animated.View>
  );
}

function Drawing({ obstacle, c }: { obstacle: ObstacleKey; c: ScenePalette }) {
  return (
    <Svg width="100%" height="100%" viewBox="0 0 41 41">
      <Ellipse cx={20} cy={39} rx={17} ry={1.8} fill={c.outline} opacity={0.18} />
      <G stroke={c.outline} strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round">
        {PROPS[obstacle](c)}
      </G>
    </Svg>
  );
}

const styles = StyleSheet.create({ shown: { opacity: 1 } });
