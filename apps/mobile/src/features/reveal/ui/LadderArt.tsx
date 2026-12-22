/**
 * The ladder's drawing (art-direction.md §3.4, A4): five rising steps, lit up to the user's,
 * and the bridge's character standing on it.
 * Lit steps are layers of their own so that each can fade in with the native driver.
 */
import { IDENTITY_KEYS, type IdentityKey } from '@paisaroll/engine';
import { useTheme } from '@paisaroll/ui';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import Svg, { G, Path } from 'react-native-svg';

import { Character, CHARACTER_ASPECT } from '@/features/bridge/Character';

/** components.md §19. */
export const HEIGHTS = [16, 26, 36, 46, 56] as const;
const STEP = 60;
/** How far a step's top and the last one's side go back, to the right and up. */
const BACK = { x: 10, y: 8 };
const WIDTH = STEP * HEIGHTS.length + BACK.x;
/** PROPOSED: his size beside the steps. */
const CHARACTER = 36;
/** The tallest step, him standing on it, and a little room for his breath. */
export const HEIGHT = HEIGHTS[4] + BACK.y / 2 + CHARACTER / CHARACTER_ASPECT + 2;
/** The part of the drawing's width that the five steps' fronts take. */
export const FRONTS = `${(100 * STEP * HEIGHTS.length) / WIDTH}%` as const;

export function LadderArt({
  current,
  lit,
  label,
  onSelect,
}: {
  current: IdentityKey;
  /** 0 to 1 for each step. */
  lit: Animated.Value[];
  label: string;
  onSelect: (key: IdentityKey) => void;
}) {
  const { colors, scheme } = useTheme();
  const at = IDENTITY_KEYS.indexOf(current);
  // PROPOSED tops: components.md §19 gives each step one colour, used here for its front.
  const unlit = { front: colors.tint, top: colors['border.subtle'] };
  const passed =
    scheme === 'dark'
      ? { front: colors['text.3'], top: colors['text.2'] }
      : { front: colors['surface.lavender'], top: colors['surface.blue'] };
  const here = {
    front: colors.primary,
    top: scheme === 'dark' ? colors['primary.pressed'] : colors['primary.light'],
  };
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} testID="reveal-ladder">
      <Drawing>
        {HEIGHTS.map((_, i) => (
          <Step key={i} i={i} paint={unlit} testID="ladder-step" />
        ))}
      </Drawing>
      {HEIGHTS.slice(0, at + 1).map((_, i) => (
        <Animated.View
          key={i}
          testID="ladder-lit"
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { opacity: lit[i] }]}
        >
          <Drawing>
            <Step i={i} paint={i === at ? here : passed} />
          </Drawing>
        </Animated.View>
      ))}
      <View
        testID="ladder-spot"
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: `${(100 * (at * STEP + (STEP + BACK.x - CHARACTER) / 2)) / WIDTH}%`,
          bottom: `${(100 * (HEIGHTS[at]! + BACK.y / 2)) / HEIGHT}%`,
          width: `${(100 * CHARACTER) / WIDTH}%`,
        }}
      >
        {/* PROPOSED: idle, the same on every step. */}
        <Character testID="ladder-character" />
      </View>
      {/* For touch only: the names below are the buttons (CL 98, Q38). */}
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[StyleSheet.absoluteFill, styles.taps]}
      >
        {IDENTITY_KEYS.map((k) => (
          <Pressable
            key={k}
            accessible={false}
            focusable={false}
            onPress={() => onSelect(k)}
            style={styles.tap}
            testID={`ladder-tap-${k}`}
          />
        ))}
      </View>
    </View>
  );
}

function Drawing({ children }: { children: React.ReactNode }) {
  return (
    <Svg width="100%" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} style={styles.drawing}>
      {children}
    </Svg>
  );
}

function Step({
  i,
  paint,
  testID,
}: {
  i: number;
  paint: { front: string; top: string };
  testID?: string;
}) {
  const left = i * STEP;
  const right = left + STEP;
  const y = HEIGHT - HEIGHTS[i]!;
  const back = y - BACK.y;
  const last = i === HEIGHTS.length - 1;
  return (
    <G testID={testID}>
      {/* The next step's front hides the rest of this one's top. */}
      <Path
        d={
          last
            ? `M${left} ${y}L${left + BACK.x} ${back}H${right + BACK.x}V${HEIGHT - BACK.y}L${right} ${HEIGHT}V${y}Z`
            : `M${left} ${y}L${left + BACK.x} ${back}H${right}V${y}Z`
        }
        fill={paint.top}
      />
      <Path d={`M${left} ${y}H${right}V${HEIGHT}H${left}Z`} fill={paint.front} />
    </G>
  );
}

const styles = StyleSheet.create({
  drawing: { aspectRatio: WIDTH / HEIGHT },
  taps: { width: FRONTS, flexDirection: 'row' },
  tap: { flex: 1 },
});
