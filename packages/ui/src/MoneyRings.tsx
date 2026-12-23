/**
 * MoneyRings (direction-ac.md §2 and §3.1): the money level as five rings, one per identity, each of
 * four arcs. They fill from the inner ring outward, clockwise from 12 o'clock. How many are filled is
 * never shown or read out (Plan §3 rule 1): this is one image element with a words-only label.
 *
 * Its motion runs once and rests. When it can't be seen (paused, scrolled away or in the background)
 * it goes straight to its last frame and never replays (motion-haptics.md §6.3, §8).
 */
import { durations, easings, type DurationName } from '@paisaroll/design-tokens';
import type { BridgeStage } from '@paisaroll/engine';
import { BRIDGE_PLANKS } from '@paisaroll/engine/bridge-scene';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
  type RefObject,
} from 'react';
import { AppState, Dimensions, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  ReduceMotion,
  runOnJS,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';

import { useTheme } from './theme';
import { useMotionSetting } from './useReduceMotion';

const RINGS = 5;
const ARCS = 4;
/** Degrees between two arcs' rounded ends. */
const GAP = 10;
/** The inner ring's radius, of half the size. */
const INNER = 0.36;
/** How strong the rings already passed are. */
const PASSED = 0.7;
/** PROPOSED: how strong the glow is at its height, and how much wider than its ring. */
const GLOW = 0.3;
const GLOW_WIDTH = 2.5;
const OUTLINE = 2;

const SIZES = { sm: geometry(120, 5), lg: geometry(240, 8) };

/** The level-up, step by step (direction-ac.md §3.4): the heading, the arcs, the glow, the tick. */
const FILL_AT = durations.long;
const GLOW_AT = FILL_AT + durations.hero;
const TICK_AT = GLOW_AT + durations.long;
const LEVEL_UP_MS = TICK_AT + durations.medium;

interface Arc {
  d: string;
  length: number;
}

export interface MoneyRingsProps {
  stage: BridgeStage;
  /** `sm` is 120 dp, for the Home card; `lg` is 240 dp, for P-Level and P-LevelUp. */
  size: 'sm' | 'lg';
  /** Outlines the next arc (ignored at the top level). */
  highlightNext?: boolean;
  /** P-LevelUp: the arcs from this stage to `stage` fill, the closed ring glows and a tick draws in. */
  levelUpFrom?: BridgeStage;
  /** Called once, as the level-up's tick completes. */
  onLevelUpEnd?: () => void;
  /** Settles it while it can't be seen, e.g. while its screen isn't focused. */
  paused?: boolean;
  /** Words only, e.g. "You are The Grinder. Next: build your emergency fund." */
  a11yLabel: string;
  testID?: string;
}

/** The arcs filled at a stage. Without the quiz there is no level, so every ring is empty (§3.1). */
const filledAt = (stage: BridgeStage) => (stage === 'no_quiz' ? 0 : BRIDGE_PLANKS[stage]);

export function MoneyRings({
  stage,
  size,
  highlightNext = false,
  levelUpFrom,
  onLevelUpEnd,
  paused = false,
  a11yLabel,
  testID,
}: MoneyRingsProps) {
  const { colors } = useTheme();
  const { box, stroke, arcs, radii } = SIZES[size];
  const filled = filledAt(stage);
  const start = levelUpFrom ? Math.min(filledAt(levelUpFrom), filled) : filled;
  const levelUp = start < filled;
  const next = highlightNext ? arcs[filled] : undefined;
  /** The level's own ring; the ones inside it are passed. */
  const ring = Math.ceil(filled / ARCS) - 1;

  const view = useRef<ComponentRef<typeof View>>(null);
  const mode = useMode(paused, view, levelUp ? LEVEL_UP_MS : durations.long);
  const moves = mode && mode === 'move';
  const end = useOnce(levelUp ? onLevelUpEnd : undefined);
  const outline = useProgress(moves, { duration: 'long' });
  const fill = useProgress(moves, { delay: FILL_AT, duration: 'hero' });
  const glow = useProgress(moves, { delay: GLOW_AT, duration: 'long' });
  const tick = useProgress(moves, { delay: TICK_AT, duration: 'medium' }, end);
  // Reduce Motion: what is new fades in, already in its last frame.
  const fade = useProgress(mode && mode === 'fade', { duration: 'medium' }, end);
  const last = mode === 'fade' ? fade : tick;
  useEffect(() => {
    // It went straight to its last frame, so no animation will end.
    if (mode && (mode === 'still' || last.get() === 1)) end();
  }, [mode, last, end]);

  const outlineStyle = useAnimatedStyle(() => ({ opacity: outline.get() }));
  const newStyle = useAnimatedStyle(() => ({ opacity: fade.get() }));
  const glowStyle = useAnimatedStyle(() => ({ opacity: GLOW * Math.sin(Math.PI * glow.get()) }));

  const paint = (i: number) =>
    i < ring * ARCS
      ? { stroke: colors['primary.light'], strokeOpacity: PASSED }
      : { stroke: colors.primary };
  /** `around`: room outside the box, for the outer ring's glow. */
  /** `base`: the rings themselves. An ID for device tests, which can't see the arcs (not views). */
  const drawing = (children: ReactNode, around = 0, base = false) => (
    <Svg
      testID={base ? (start === 0 ? 'rings-empty' : 'rings-built') : undefined}
      width={box + 2 * around}
      height={box + 2 * around}
      viewBox={`${-around} ${-around} ${box + 2 * around} ${box + 2 * around}`}
    >
      {children}
    </Svg>
  );
  const glowRoom = stroke * GLOW_WIDTH;

  return (
    <View
      ref={view}
      accessible
      accessibilityRole="image"
      accessibilityLabel={a11yLabel}
      style={{ width: box, height: box }}
      testID={testID}
    >
      {drawing(
        <>
          {arcs.map((arc, i) => (
            <Path
              key={arc.d}
              d={arc.d}
              {...line}
              stroke={colors.tint}
              strokeWidth={stroke}
              testID={i < filled ? undefined : 'plank'}
            />
          ))}
          {arcs.slice(0, start).map((arc, i) => (
            <Path
              key={arc.d}
              d={arc.d}
              {...line}
              {...paint(i)}
              strokeWidth={stroke}
              testID="plank-built"
            />
          ))}
        </>,
        0,
        true,
      )}
      {next ? (
        <Animated.View style={[StyleSheet.absoluteFill, outlineStyle]} testID="plank-next">
          {drawing(
            <>
              <Path d={next.d} {...line} stroke={colors.primary} strokeWidth={stroke + OUTLINE} />
              <Path d={next.d} {...line} stroke={colors.tint} strokeWidth={stroke - OUTLINE} />
            </>,
          )}
        </Animated.View>
      ) : null}
      {levelUp ? (
        <>
          <Animated.View
            style={[styles.glow, { left: -glowRoom, top: -glowRoom }, glowStyle]}
            testID="rings-glow"
          >
            {drawing(
              <Circle
                cx={box / 2}
                cy={box / 2}
                r={radii[ring]}
                fill="none"
                stroke={colors.primary}
                strokeWidth={stroke * GLOW_WIDTH}
              />,
              glowRoom,
            )}
          </Animated.View>
          <Animated.View style={[StyleSheet.absoluteFill, newStyle]} testID="rings-new">
            {drawing(
              <>
                {arcs.slice(start, filled).map((arc, k) => (
                  <Drawn
                    key={arc.d}
                    line={arc}
                    progress={fill}
                    from={k / (filled - start)}
                    to={(k + 1) / (filled - start)}
                    {...paint(start + k)}
                    strokeWidth={stroke}
                    testID="plank-new"
                  />
                ))}
                <Drawn
                  line={tickLine(box)}
                  progress={tick}
                  from={0}
                  to={1}
                  stroke={colors.primary}
                  strokeWidth={stroke / 2}
                  testID="rings-tick"
                />
              </>,
            )}
          </Animated.View>
        </>
      ) : null}
    </View>
  );
}

const line = { fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

const styles = StyleSheet.create({ glow: { position: 'absolute' } });

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** A line that draws itself while `progress` goes from `from` to `to`. */
function Drawn({
  line: { d, length },
  progress,
  from,
  to,
  ...paint
}: {
  line: Arc;
  progress: SharedValue<number>;
  from: number;
  to: number;
  stroke: string;
  strokeOpacity?: number;
  strokeWidth: number;
  testID: string;
}) {
  const animatedProps = useAnimatedProps(() => {
    const drawn = Math.min(1, Math.max(0, (progress.get() - from) / (to - from)));
    // Hidden before it starts: a rounded end would show as a dot.
    return { strokeDashoffset: length * (1 - drawn), opacity: drawn > 0 ? 1 : 0 };
  });
  return (
    <AnimatedPath
      d={d}
      {...line}
      {...paint}
      strokeDasharray={[length, length * 2]}
      animatedProps={animatedProps}
    />
  );
}

function geometry(box: number, stroke: number) {
  const middle = box / 2;
  const outer = middle - stroke / 2;
  const inner = middle * INNER;
  const radii = Array.from(
    { length: RINGS },
    (_, i) => inner + (i * (outer - inner)) / (RINGS - 1),
  );
  const arcs = radii.flatMap((r) => {
    // The rounded ends reach past the line's own.
    const margin = (GAP / 2) * (Math.PI / 180) + stroke / 2 / r;
    const at = (angle: number) =>
      `${(middle + r * Math.sin(angle)).toFixed(3)} ${(middle - r * Math.cos(angle)).toFixed(3)}`;
    return Array.from({ length: ARCS }, (_, i): Arc => {
      const from = (i * Math.PI) / 2 + margin;
      const to = ((i + 1) * Math.PI) / 2 - margin;
      return { d: `M${at(from)}A${r} ${r} 0 0 1 ${at(to)}`, length: r * (to - from) };
    });
  });
  return { box, stroke, radii, arcs };
}

/** PROPOSED: the tick's shape, in the middle, well inside the inner ring. */
function tickLine(box: number): Arc {
  const u = box / 240;
  const c = box / 2;
  return {
    d: `M${c - 16 * u} ${c + u}L${c - 5 * u} ${c + 12 * u}L${c + 16 * u} ${c - 11 * u}`,
    length: u * (Math.hypot(11, 11) + Math.hypot(21, 23)),
  };
}

/** Keeps `callback` to one call, whichever way the motion ends. */
function useOnce(callback: (() => void) | undefined) {
  const latest = useRef(callback);
  useEffect(() => {
    latest.current = callback;
  });
  const called = useRef(false);
  return useCallback(() => {
    if (called.current) return;
    called.current = true;
    latest.current?.();
  }, []);
}

/** `move`; `fade` under Reduce Motion; `still` when it can't be seen; null until the setting is read. */
function useMode(
  paused: boolean,
  view: RefObject<ComponentRef<typeof View> | null>,
  forMs: number,
): 'move' | 'fade' | 'still' | null {
  const reduced = useMotionSetting();
  const [active, setActive] = useState(AppState.currentState !== 'background');
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) =>
      setActive(state === 'active'),
    );
    return () => subscription.remove();
  }, []);
  const outOfView = useOutOfView(view, forMs);
  if (paused || !active || outOfView) return 'still';
  if (reduced === null) return null;
  return reduced ? 'fade' : 'move';
}

const LOOK_EVERY_MS = 250;

/** Whether `view` is scrolled out of the window. Only looked at for `forMs`, while it may be moving. */
function useOutOfView(view: RefObject<ComponentRef<typeof View> | null>, forMs: number) {
  const [out, setOut] = useState(false);
  useEffect(() => {
    const look = () =>
      view.current?.measureInWindow((_x, y, _width, height) => {
        if (height > 0) setOut(y + height <= 0 || y >= Dimensions.get('window').height);
      });
    look();
    const again = setInterval(look, LOOK_EVERY_MS);
    const stop = setTimeout(() => clearInterval(again), forMs);
    return () => {
      clearInterval(again);
      clearTimeout(stop);
    };
  }, [view, forMs]);
  return out;
}

/**
 * Runs once from 0 to 1 when `run` is true, then calls `onEnd`. False: straight to 1. Null: waits.
 */
function useProgress(
  run: boolean | null,
  { delay = 0, duration }: { delay?: number; duration: DurationName },
  onEnd?: () => void,
): SharedValue<number> {
  const progress = useSharedValue(0);
  useEffect(() => {
    if (run === null) return;
    if (!run || progress.get() === 1) {
      progress.set(1);
      return;
    }
    // Reanimated only reads the phone's setting when the app starts, so `run` decides instead.
    const reduceMotion = ReduceMotion.Never;
    const timing = {
      duration: durations[duration],
      easing: Easing.bezier(...easings.standard),
      reduceMotion,
    };
    progress.set(
      withDelay(
        delay,
        withTiming(1, timing, (finished) => {
          'worklet';
          if (finished && onEnd) runOnJS(onEnd)();
        }),
        reduceMotion,
      ),
    );
  }, [run, delay, duration, onEnd, progress]);
  return progress;
}
