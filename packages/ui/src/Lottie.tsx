/**
 * A short Lottie animation (ADR 0313; motion-haptics.md §9 rules 3–5 and §10). It plays once and
 * rests on its last frame. `plays` repeats it, but never past `SETTLE_SECONDS`, so nothing loops
 * forever. Reduce Motion: a still frame. It stops in the background, and while `paused`, and carries
 * on from there. Files are at most 50 KB, without masks or mattes, and credited in the app's
 * assets/art/credits.json.
 */
import LottieView, { type AnimationObject } from 'lottie-react-native';
import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { useMotionSetting } from './useReduceMotion';

/** Every animation is at rest by then (motion-haptics.md §9 rule 3). */
const SETTLE_SECONDS = 5;

/** An imported Lottie JSON file. */
export type LottieSource = AnimationObject;

export interface LottieProps {
  source: LottieSource;
  /** Width in dp; the height follows the animation's own shape. */
  size: number;
  /** How many times to play, as far as fits in 5 s. */
  plays?: number;
  /** The frame shown under Reduce Motion, when the last one says little. */
  stillFrame?: number;
  /** Holds it still while it can't be seen, e.g. while its screen isn't focused. */
  paused?: boolean;
  /** Leave out when it is decorative: it is then hidden from screen readers. */
  accessibilityLabel?: string;
  testID?: string;
}

export function Lottie({
  source,
  size,
  plays = 1,
  stillFrame = source.op - 1,
  paused = false,
  accessibilityLabel,
  testID,
}: LottieProps) {
  const reduced = useMotionSetting();
  const view = {
    ...(accessibilityLabel
      ? ({ accessible: true, accessibilityRole: 'image', accessibilityLabel } as const)
      : ({
          accessible: false,
          accessibilityElementsHidden: true,
          importantForAccessibility: 'no-hide-descendants',
        } as const)),
    source,
    style: { width: size, aspectRatio: source.w / source.h },
    testID,
  };
  if (reduced === false) return <Player view={view} plays={plays} paused={paused} />;
  // Not known yet: the first frame, so nothing moves before we know.
  const progress = reduced ? (stillFrame - source.ip) / (source.op - source.ip) : 0;
  return <LottieView {...view} loop={false} autoPlay={false} progress={progress} />;
}

function Player({
  view,
  plays,
  paused,
}: {
  view: { source: LottieSource };
  plays: number;
  paused: boolean;
}) {
  const { ip, op, fr } = view.source;
  const most = Math.max(1, Math.min(plays, Math.floor(SETTLE_SECONDS / ((op - ip) / fr))));
  const player = useRef<LottieView>(null);
  /** Plays started and finished so far. */
  const count = useRef({ started: 0, finished: 0 });
  const running = useAppActive() && !paused;

  useEffect(() => {
    const { started, finished } = count.current;
    if (!running) {
      if (started > finished) player.current?.pause();
    } else if (started === 0) {
      count.current.started = 1;
      player.current?.play(ip, op);
    } else if (started > finished) player.current?.resume();
  }, [running, ip, op]);

  return (
    <LottieView
      {...view}
      ref={player}
      loop={false}
      autoPlay={false}
      onAnimationFinish={(isCancelled) => {
        // A pause also ends a play on iOS, as cancelled.
        if (isCancelled) return;
        count.current.finished++;
        if (count.current.finished >= most) return;
        count.current.started++;
        player.current?.play(ip, op);
      }}
    />
  );
}

/** False while the app is in the background or covered by the system. */
function useAppActive(): boolean {
  const [active, setActive] = useState(AppState.currentState !== 'background');
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) =>
      setActive(state === 'active'),
    );
    return () => subscription.remove();
  }, []);
  return active;
}
