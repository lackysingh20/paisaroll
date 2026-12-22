import { useState } from 'react';

/**
 * For a sheet that is a route of its own, or whose buttons navigate: `leave(go)` closes the sheet,
 * and `go` runs once it has left the screen (BottomSheet's `onClosed`).
 */
export function useSheetExit() {
  const [next, setNext] = useState<{ go: () => void } | null>(null);
  return {
    visible: next === null,
    leave: (go: () => void) => setNext((n) => n ?? { go }),
    onClosed: () => next?.go(),
  };
}
