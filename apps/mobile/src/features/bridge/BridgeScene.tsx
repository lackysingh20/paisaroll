/**
 * BridgeScene (components.md §20; art-direction.md §2–3), drawn in code until the Rive art arrives,
 * behind the same props. The API sends only the stage; the plank count lives here (Bridge §1) and is
 * never shown or read out (Plan §3 rule 1). One image element with a words-only label. PROPOSED: the
 * drawing itself.
 *
 * It all runs once and rests, and jumps to its last frame when it can't be seen: under Reduce Motion,
 * without focus, scrolled away or in the background (motion-haptics.md §6.2–6.3, §8).
 */
import { durations, easings, radii } from '@paisaroll/design-tokens';
import type { ObstacleKey } from '@paisaroll/engine';
import { useTheme } from '@paisaroll/ui';
import { useIsFocused } from 'expo-router';
import { useRef, type ComponentRef, type ReactNode } from 'react';
import { StyleSheet, View, type DimensionValue } from 'react-native';
import Animated, { Easing, useAnimatedStyle } from 'react-native-reanimated';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { BREATH_MS, Character, CHARACTER_ASPECT } from './Character';
import { Obstacle } from './Obstacle';
import { useMayMove, useOutOfView, useProgress } from './scene-motion';
import { scenePalette, type ScenePalette } from './scene-palette';

export type BridgeStage =
  'no_quiz' | 'rookie' | 'grinder' | 'strategist' | 'money_master' | 'high_roller';

/** Bridge §1 (components.md §20): planks built per stage, of 20. */
export const PLANKS: Record<BridgeStage, number> = {
  no_quiz: 8,
  rookie: 2,
  grinder: 8,
  strategist: 12,
  money_master: 16,
  high_roller: 20,
};
const TOTAL = 20;

// The drawing's own units: 3:2, about one per dp on a phone.
const W = 360;
const H = 240;
/** Where the bridge meets each bank. */
const NEAR = 54;
const FAR = 272;
const STEP = (FAR - NEAR) / TOTAL;
/** The front edge of the deck at the banks, and how far the arch rises above it. */
const DECK = 156;
const RISE = 17;
/** From the deck's front edge to its back one. */
const DEPTH = { x: 5, y: -14 };
const THICK = 5;
const HE_IS = { width: 40, height: 40 / CHARACTER_ASPECT };
/** Across: on the far bank, in front of the house. */
const ACROSS = 288;
const PROP = 34;

/** The deck's front edge at `x`; level on the banks. */
function deckY(x: number): number {
  'worklet';
  if (x <= NEAR || x >= FAR) return DECK;
  const t = (2 * (x - NEAR)) / (FAR - NEAR) - 1;
  return DECK - RISE * (1 - t * t);
}
const middle = (slot: number) => NEAR + (slot + 0.5) * STEP;
/** He stands on the last built plank, or on the far bank once they all are. */
const standsAt = (built: number) => (built >= TOTAL ? ACROSS : middle(built - 1));

const wide = (n: number): DimensionValue => `${(n / W) * 100}%`;
const high = (n: number): DimensionValue => `${(n / H) * 100}%`;

// The level-up (motion-haptics.md §6.2): the heading has 600 ms, then the planks build.
const BUILD_AT = 600;
const PLANK_MS = durations.medium;
const PLANK_GAP = 70;
const DROP = 8;
const HIGHLIGHT_MS = durations.long;
/** 70 ms apart, or less when that many wouldn't all be in place within `hero`. */
const gapOf = (planks: number) =>
  Math.min(PLANK_GAP, (durations.hero - PLANK_MS) / Math.max(1, planks - 1));

const enter = Easing.bezier(...easings.emphasizedDecelerate);
const walk = Easing.inOut(Easing.sin);

export interface BridgeSceneProps {
  stage: BridgeStage;
  /** Gentle highlight on the next plank (ignored when across). */
  highlightNext?: boolean;
  /** The one prop past the next gap; null or left out: none. */
  obstacle?: ObstacleKey | null;
  /** Words only, e.g. "You're The Grinder. Next: build your emergency fund." */
  a11yLabel: string;
  /** P-LevelUp: the planks from this stage to `stage` build one by one (motion-haptics.md §6.2). */
  from?: BridgeStage;
  testID?: string;
}

export function BridgeScene({
  stage,
  highlightNext = false,
  obstacle = null,
  a11yLabel,
  from,
  testID,
}: BridgeSceneProps) {
  const { scheme } = useTheme();
  const c = scenePalette[scheme];
  const focused = useIsFocused();
  const view = useRef<ComponentRef<typeof View>>(null);

  const built = PLANKS[stage];
  const start = from ? Math.min(PLANKS[from], built) : built;
  const gap = gapOf(built - start);
  const buildEnd = start < built ? BUILD_AT + (built - start - 1) * gap + PLANK_MS : 0;

  const movesFor = Math.max(buildEnd + HIGHLIGHT_MS, BREATH_MS);
  const outOfView = useOutOfView(view, movesFor, obstacle);
  const paused = !focused || outOfView;
  const move = useMayMove(paused);

  const across = built >= TOTAL;
  return (
    <View
      ref={view}
      accessible
      accessibilityRole="image"
      accessibilityLabel={a11yLabel}
      style={styles.scene}
      testID={testID}
    >
      <Svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`} style={StyleSheet.absoluteFill}>
        <Land c={c} />
        <Beams c={c} />
        {Array.from({ length: TOTAL }, (_, i) =>
          i < start ? (
            <G key={i} testID="plank-built">
              <Plank slot={i} c={c} />
            </G>
          ) : (
            <G key={i} testID={i < built ? undefined : 'plank'}>
              <Slot slot={i} c={c} />
            </G>
          ),
        )}
      </Svg>

      {Array.from({ length: built - start }, (_, k) => (
        <NewPlank key={start + k} slot={start + k} delay={BUILD_AT + k * gap} move={move} c={c} />
      ))}
      {highlightNext && !across ? (
        <NextPlank slot={built} delay={buildEnd} move={move} c={c} />
      ) : null}

      {across ? null : (
        <Obstacle
          obstacle={obstacle}
          colors={c}
          move={move}
          style={spot(middle(built) + 2.1 * STEP, DECK_MIDDLE, PROP, PROP)}
        />
      )}
      <Walk from={standsAt(start)} to={standsAt(built)} end={buildEnd} move={move}>
        <View
          style={spot(standsAt(built), DECK_MIDDLE, HE_IS.width, HE_IS.height)}
          testID="character-spot"
        >
          <Character
            mood={from || across ? 'proud' : obstacle ? 'thinking' : 'idle'}
            paused={paused}
          />
        </View>
      </Walk>
    </View>
  );
}

/** From the deck's front edge to where things stand on it. */
const DECK_MIDDLE = -4;

/** A box that stands on the deck at `x`. */
function spot(x: number, above: number, width: number, height: number) {
  return {
    position: 'absolute',
    left: wide(x - width / 2),
    top: high(deckY(x) + above - height),
    width: wide(width),
    height: high(height),
  } as const;
}

/** Where a slot is drawn on its own: the box around it, with room for its outline. */
function slotBox(slot: number) {
  const x = NEAR + slot * STEP - 2;
  const y = Math.min(deckY(x + 2), deckY(x + 2 + STEP)) + DEPTH.y - 2;
  const width = STEP + DEPTH.x + 4;
  const height = THICK - DEPTH.y + 7;
  return {
    viewBox: `${x} ${y} ${width} ${height}`,
    style: {
      position: 'absolute',
      left: wide(x),
      top: high(y),
      width: wide(width),
      height: high(height),
    },
  } as const;
}

/** The top of a slot, as a path. */
function topOf(slot: number): string {
  const l = NEAR + slot * STEP + 0.7;
  const r = l + STEP - 1.4;
  const { x, y } = DEPTH;
  return `M${l} ${deckY(l)} L${r} ${deckY(r)} L${r + x} ${deckY(r) + y} L${l + x} ${deckY(l) + y} Z`;
}

function Plank({ slot, c }: { slot: number; c: ScenePalette }) {
  const l = NEAR + slot * STEP + 0.7;
  const r = l + STEP - 1.4;
  return (
    <G stroke={c.outline} strokeWidth={1.1} strokeLinejoin="round">
      <Path
        d={`M${l} ${deckY(l)} L${r} ${deckY(r)} V${deckY(r) + THICK} L${l} ${deckY(l) + THICK} Z`}
        fill={c.woodSide}
      />
      <Path d={topOf(slot)} fill={c.woodTop} />
    </G>
  );
}

function Slot({ slot, c }: { slot: number; c: ScenePalette }) {
  return (
    <Path
      d={topOf(slot)}
      fill="none"
      stroke={c.slot}
      strokeWidth={0.9}
      strokeDasharray="2.4 1.8"
      opacity={0.6}
    />
  );
}

interface TimedProps {
  slot: number;
  delay: number;
  /** From `useMayMove`. */
  move: boolean | null;
  c: ScenePalette;
}

function NewPlank({ slot, delay, move, c }: TimedProps) {
  const { viewBox, style } = slotBox(slot);
  const progress = useProgress(move, { delay, duration: PLANK_MS, easing: enter });
  const landing = useAnimatedStyle(() => ({
    opacity: progress.get(),
    transform: [{ translateY: -DROP * (1 - progress.get()) }],
  }));
  return (
    <Animated.View style={[style, landing]} testID="plank-new">
      <Svg width="100%" height="100%" viewBox={viewBox}>
        <Plank slot={slot} c={c} />
      </Svg>
    </Animated.View>
  );
}

function NextPlank({ slot, delay, move, c }: TimedProps) {
  const { viewBox, style } = slotBox(slot);
  const progress = useProgress(move, { delay, duration: HIGHLIGHT_MS, easing: enter });
  const fade = useAnimatedStyle(() => ({ opacity: progress.get() }));
  return (
    <Animated.View style={[style, fade]} testID="plank-next">
      <Svg width="100%" height="100%" viewBox={viewBox}>
        <Path d={topOf(slot)} fill={c.next} fillOpacity={0.28} stroke={c.next} strokeWidth={1.8} />
      </Svg>
    </Animated.View>
  );
}

/** He follows the planks as they land, along the arch. Percentages are of the scene. */
function Walk({
  from,
  to,
  end,
  move,
  children,
}: {
  from: number;
  to: number;
  end: number;
  move: boolean | null;
  children: ReactNode;
}) {
  // Half a plank's drop behind the first, so there is always one under his feet.
  const delay = BUILD_AT + PLANK_MS / 2;
  const progress = useProgress(move, {
    delay,
    duration: Math.max(0, end - delay),
    easing: walk,
  });
  const step = useAnimatedStyle(() => {
    const x = from + (to - from) * progress.get();
    return {
      transform: [
        { translateX: `${((x - to) / W) * 100}%` },
        { translateY: `${((deckY(x) - deckY(to)) / H) * 100}%` },
      ],
    };
  });
  return (
    <Animated.View style={[StyleSheet.absoluteFill, step]} testID="character-walk">
      {children}
    </Animated.View>
  );
}

/** Sky, hills, water and the two banks, with a house and a tree on the far one. */
function Land({ c }: { c: ScenePalette }) {
  return (
    <>
      <Defs>
        <LinearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={c.skyTop} />
          <Stop offset="1" stopColor={c.skyBottom} />
        </LinearGradient>
      </Defs>
      <Rect width={W} height={H} fill="url(#sky)" />
      <G fill={c.cloud} opacity={0.85}>
        <Path d="M58 50 A9 9 0 0 1 66 36 A14 14 0 0 1 92 34 A10 10 0 0 1 106 50 Z" />
        <Path d="M214 34 A7 7 0 0 1 221 23 A11 11 0 0 1 241 22 A8 8 0 0 1 251 34 Z" />
      </G>
      <Path
        d="M0 128 V104 C46 84 88 92 126 112 C168 90 226 82 270 108 C304 92 336 92 360 100 V128 Z"
        fill={c.hill}
      />

      <Rect y={126} width={W} height={H - 126} fill={c.water} />
      <Path
        d="M84 178 H112 M132 206 H172 M204 184 H226 M96 224 H118 M214 220 H244 M146 146 H160"
        stroke={c.ripple}
        strokeWidth={2.4}
        strokeLinecap="round"
        opacity={0.6}
      />

      <G stroke={c.outline} strokeWidth={1.4} strokeLinejoin="round">
        <Path d="M-4 156 H54 L60 196 L52 244 H-4 Z" fill={c.earth} />
        <Path d="M-4 134 H59 L54 160 C40 163 20 159 -4 163 Z" fill={c.grass} />
        <Path d="M272 156 H364 V244 H276 L266 196 Z" fill={c.earth} />
        <Path d="M277 134 H364 V163 C340 159 306 163 272 160 Z" fill={c.grass} />

        <Path d="M308 140 V116 H314 V140 Z" fill={c.trunk} />
        <Circle cx={311} cy={103} r={16} fill={c.leaf} />
        <Path d="M326 142 V110 H350 V142 Z" fill={c.wall} />
        <Path d="M321 112 L338 93 L355 112 Z" fill={c.roof} />
        <Path d="M329.5 142 V127 H336.5 V142 Z" fill={c.door} />
        <Rect x={340} y={120} width={7} height={8} fill={c.window} />
      </G>
      <G fill={c.leaf}>
        <Ellipse cx={14} cy={141} rx={7} ry={3} />
        <Ellipse cx={34} cy={151} rx={5} ry={2.2} />
      </G>
    </>
  );
}

/** What the planks lie on, from bank to bank. */
function Beams({ c }: { c: ScenePalette }) {
  const along = (dx: number, dy: number) =>
    Array.from({ length: TOTAL + 1 }, (_, i) => {
      const x = NEAR + i * STEP;
      return `${i ? 'L' : 'M'}${x + dx} ${deckY(x) + dy}`;
    }).join(' ');
  return (
    <G fill="none" stroke={c.beam} strokeLinecap="round" strokeLinejoin="round">
      <Path d={along(DEPTH.x, DEPTH.y + 3)} strokeWidth={2.2} />
      <Path d={along(0, THICK + 1)} strokeWidth={3} />
    </G>
  );
}

const styles = StyleSheet.create({
  scene: { width: '100%', aspectRatio: W / H, borderRadius: radii.xl, overflow: 'hidden' },
});
