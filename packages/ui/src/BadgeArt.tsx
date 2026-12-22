/**
 * The six badge medallions (art-direction.md §4.4, A12; components.md §26), one drawing each.
 * Earned: in colour with a lavender ring. Locked: the same drawing in grey with a lock. No numbers,
 * letters or ₹: the badge's name is app text. Decorative: the label beside it says the same.
 */
import type { ReactNode } from 'react';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

import { useTheme } from './theme';

interface Paint {
  /** The main shape. */
  main: string;
  /** What stands behind or under it. */
  soft: string;
  /** Small marks on top of the main shape. */
  mark: string;
  /** Poles, legs and other thin parts. */
  line: string;
}

/** In a 56 × 56 box; everything stays within 20 of its centre. */
export const BADGE_ART = {
  // A flag on a small rise, whatever the goal was (owner, batch 7).
  goal_achiever: (p) => (
    <>
      <Ellipse cx={28} cy={41} rx={13} ry={3.5} fill={p.soft} />
      <Path d="M22 15V41" stroke={p.line} strokeWidth={2.5} strokeLinecap="round" />
      <Path d="M23 15.5C28 12.5 33 18.5 40 15.5V28.5C33 31.5 28 25.5 23 28.5Z" fill={p.main} />
    </>
  ),
  // Seven dots in an arc.
  streak_7: (p) => (
    <>
      {[-105, -70, -35, 0, 35, 70, 105].map((deg) => {
        const a = (deg * Math.PI) / 180;
        return (
          <Circle
            key={deg}
            testID="badge-dot"
            cx={28 + 15 * Math.sin(a)}
            cy={28 - 15 * Math.cos(a)}
            r={3.6}
            fill={p.main}
          />
        );
      })}
    </>
  ),
  // A closed wallet.
  no_spend_hero: (p) => (
    <>
      <Path d="M17 21L34 15.5C35.5 15 37 16 37 17.5V24H17Z" fill={p.soft} />
      <Rect x={13} y={20} width={30} height={21} rx={4.5} fill={p.main} />
      <Path d="M16.5 24.5H39.5" stroke={p.mark} strokeWidth={1.5} strokeLinecap="round" />
      <Rect x={33} y={27.5} width={12} height={8} rx={4} fill={p.soft} />
      <Circle cx={37.5} cy={31.5} r={1.8} fill={p.line} />
    </>
  ),
  // A piggy bank.
  saver_10k: (p) => (
    <>
      <Path
        d="M15.5 27C12.5 27 12 23.5 14 22.5"
        stroke={p.line}
        strokeWidth={2}
        strokeLinecap="round"
        fill="none"
      />
      <Path d="M21.5 35V41M33 35V41" stroke={p.line} strokeWidth={4.5} strokeLinecap="round" />
      <Path d="M31 21.5L38 16.5V25Z" fill={p.soft} />
      <Ellipse cx={27.5} cy={28.5} rx={13} ry={10} fill={p.main} />
      <Rect x={37} y={26} width={7} height={7.5} rx={3} fill={p.main} />
      <Path d="M23.5 21.8H30" stroke={p.mark} strokeWidth={2} strokeLinecap="round" />
      <Circle cx={35} cy={26} r={1.4} fill={p.mark} />
    </>
  ),
  // A ribbon rosette.
  a_grade: (p) => (
    <>
      <Path d="M21 28L16.5 42L22.5 40L26 44.5L29 31Z" fill={p.soft} />
      <Path d="M35 28L39.5 42L33.5 40L30 44.5L27 31Z" fill={p.soft} />
      <Circle cx={28} cy={23.5} r={11} fill={p.main} />
      <Circle cx={28} cy={23.5} r={7} stroke={p.mark} strokeWidth={1.75} fill="none" />
    </>
  ),
  // Three heads, side by side.
  squad_builder: (p) => (
    <>
      <Circle cx={17.5} cy={24} r={4.5} fill={p.soft} />
      <Path d="M10 38C10 33 13 30.5 17.5 30.5S25 33 25 38Z" fill={p.soft} />
      <Circle cx={38.5} cy={24} r={4.5} fill={p.soft} />
      <Path d="M31 38C31 33 34 30.5 38.5 30.5S46 33 46 38Z" fill={p.soft} />
      <Circle cx={28} cy={21} r={6} fill={p.main} />
      <Path d="M18 41C18 33.5 22 29.5 28 29.5S38 33.5 38 41Z" fill={p.main} />
    </>
  ),
} as const satisfies Record<string, (paint: Paint) => ReactNode>;

export type BadgeArtName = keyof typeof BADGE_ART;

export interface BadgeArtProps {
  badge: BadgeArtName;
  earned: boolean;
  size: 56 | 96;
}

export function BadgeArt({ badge, earned, size }: BadgeArtProps) {
  const { colors, scheme } = useTheme();
  const dark = scheme === 'dark';
  // PROPOSED colours (components.md §26 gives them for an icon). In dark `surface.lavender` is a
  // grey, and `primary` is the lavender.
  const lavender = dark ? colors.primary : colors['surface.lavender'];
  const paint: Paint = earned
    ? {
        main: colors.primary,
        soft: dark ? colors.muted : lavender,
        mark: colors.onPrimary,
        line: colors.ink,
      }
    : {
        main: colors['text.3'],
        soft: colors['border.control'],
        mark: colors.tint,
        line: colors['text.3'],
      };
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 56 56"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID={`badge-art-${badge}`}
    >
      <Circle cx={28} cy={28} r={28} fill={colors.tint} />
      {earned ? (
        <Circle
          testID="badge-ring"
          cx={28}
          cy={28}
          r={26.5}
          stroke={lavender}
          strokeWidth={3}
          fill="none"
        />
      ) : null}
      {BADGE_ART[badge](paint)}
      {earned ? null : (
        <G testID="badge-lock">
          <Circle cx={46} cy={46} r={9} fill={colors.bg} />
          <Path
            d="M42.8 45.5V43.4A3.2 3.2 0 0 1 49.2 43.4V45.5"
            stroke={colors['text.3']}
            strokeWidth={1.8}
            fill="none"
          />
          <Rect x={41.25} y={45} width={9.5} height={6.5} rx={1.7} fill={colors['text.3']} />
        </G>
      )}
    </Svg>
  );
}
