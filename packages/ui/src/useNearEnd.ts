import { useRef } from 'react';
import type { ScrollViewProps } from 'react-native';

/**
 * What a scroller needs to call `onNearEnd` while it is within one screenful of its end: as it
 * scrolls, and when its content or the screen changes size, as a short page leaves nothing to scroll.
 */
export function useNearEnd(
  onNearEnd: (() => void) | undefined,
): Pick<ScrollViewProps, 'onScroll' | 'onContentSizeChange' | 'onLayout' | 'scrollEventThrottle'> {
  const size = useRef({ content: 0, screen: 0, y: 0 });
  if (!onNearEnd) return {};
  const measured = (now: Partial<typeof size.current>) => {
    const { content, screen, y } = Object.assign(size.current, now);
    if (screen > 0 && content > 0 && content - y - screen < screen) onNearEnd();
  };
  return {
    onScroll: ({ nativeEvent: { contentOffset, contentSize, layoutMeasurement } }) =>
      measured({
        content: contentSize.height,
        screen: layoutMeasurement.height,
        y: contentOffset.y,
      }),
    onContentSizeChange: (_, height) => measured({ content: height }),
    onLayout: (e) => measured({ screen: e.nativeEvent.layout.height }),
    scrollEventThrottle: 100,
  };
}
