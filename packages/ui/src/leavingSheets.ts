/**
 * Two native modals can't swap in one step on iOS: the second is refused while the first is still
 * up. So a sheet that opens as another leaves waits until that one has gone.
 */
let leaving = 0;
const waiting = new Set<() => void>();

/** Marks a sheet as on its way out; call the result once it's gone. */
export function sheetLeaving(): () => void {
  leaving++;
  return () => {
    leaving--;
    if (leaving > 0) return;
    const ready = [...waiting];
    waiting.clear();
    ready.forEach((open) => open());
  };
}

/** Runs `open` now, or once no sheet is leaving. Returns a cancel. */
export function whenSheetsGone(open: () => void): () => void {
  if (leaving === 0) open();
  else waiting.add(open);
  return () => void waiting.delete(open);
}
