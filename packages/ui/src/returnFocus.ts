import {
  createContext,
  useContext,
  useEffect,
  useRef,
  type ComponentRef,
  type RefObject,
} from 'react';
import {
  AccessibilityInfo,
  findNodeHandle,
  type GestureResponderEvent,
  type View,
} from 'react-native';

/**
 * Where the screen reader goes when a sheet or a modal closes: the control that opened it
 * (accessibility.md §3.4; WCAG 2.4.3). The kit's controls note their own press (`useOpener`), and what
 * opens takes the last one with it (`useReturnFocus`), so no screen has to pass anything on.
 */
type Control = ComponentRef<typeof View>;
interface Opener {
  control: RefObject<Control | null>;
  route: string;
}
let pressed: Opener | null = null;
/**
 * A function, for the React Compiler: it takes `const opener = pressed` for the same thing as
 * `pressed`, and would read it as the modal closes, when the last press is the modal's own Close.
 */
const lastPressed = () => pressed;
/** Sheets on screen: a press inside one doesn't count, so a sheet it leads to returns past both. */
let sheets = 0;

/**
 * Reads the screen in front, so that focus isn't taken away from one a sheet led to; the app's root
 * gives its router's path. A function, so that a change of screen renders no control again.
 */
export const CurrentRoute = createContext<() => string>(() => '');

/**
 * For a control that may open a sheet or a modal: put `props` on it, and call `note` where something
 * other than a press opens one (a screen reader's action).
 */
export function useOpener(onPress: ((event: GestureResponderEvent) => void) | null | undefined) {
  const route = useContext(CurrentRoute);
  const control = useRef<Control>(null);
  const note = () => {
    if (sheets === 0) pressed = { control, route: route() };
  };
  return {
    note,
    props: {
      ref: control,
      onPress: onPress
        ? (event: GestureResponderEvent) => {
            note();
            onPress(event);
          }
        : undefined,
    },
  };
}

/**
 * PROPOSED, to check on a device: how long after closing. Focus sent to a control still covered is
 * lost, and each platform moves focus itself as a native modal goes.
 */
const WAIT_MS = { sheet: 100, screen: 600 };

/** While `up`, a sheet or a modal screen is there; once it isn't, focus goes back to its opener. */
export function useReturnFocus(up: boolean, kind: keyof typeof WAIT_MS): void {
  const route = useContext(CurrentRoute);
  useEffect(() => {
    if (!up) return;
    const opener = lastPressed();
    if (kind === 'sheet') sheets += 1;
    return () => {
      if (kind === 'sheet') sheets -= 1;
      if (!opener) return;
      setTimeout(() => {
        // Another sheet took its place, or it led to another screen: focus belongs there.
        if (sheets > 0 || route() !== opener.route) return;
        const node = opener.control.current && findNodeHandle(opener.control.current);
        if (node) AccessibilityInfo.setAccessibilityFocus(node);
      }, WAIT_MS[kind]);
    };
  }, [up, kind, route]);
}
