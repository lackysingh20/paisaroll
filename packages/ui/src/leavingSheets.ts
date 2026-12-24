/**
 * Two native modals can't swap in one step on iOS: the second is refused while the first is still
 * up. So a sheet that opens as another leaves waits until that one has gone.
 */
let leaving = 0;
const waiting = new Set<() => void>();

/**
 * A leave that hasn't ended by now is let go, so one exit whose end never arrives can't keep every
 * later sheet waiting for good. Longer than any sheet exit: BottomSheet leaves in the `short`
 * duration (200 ms, design-tokens motion.ts; Reduce Motion too), and the longest motion token,
 * `hero`, is 1000 ms. PROPOSED.
 */
export const SHEET_LEAVE_TIMEOUT_MS = 2000;

/** Marks a sheet as on its way out; call the result once it's gone. Counted once, whichever first. */
export function sheetLeaving(): () => void {
  leaving++;
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    clearTimeout(timer);
    leaving--;
    if (leaving > 0) return;
    const ready = [...waiting];
    waiting.clear();
    ready.forEach((open) => open());
  };
  const timer = setTimeout(() => {
    // Seen in device logs, so we learn whether this happens outside tests.
    console.warn(
      JSON.stringify({
        code: 'sheet_leave_timeout',
        message: `a sheet's exit didn't end within ${SHEET_LEAVE_TIMEOUT_MS} ms; released`,
      }),
    );
    finish();
  }, SHEET_LEAVE_TIMEOUT_MS);
  return finish;
}

/** Runs `open` now, or once no sheet is leaving. Returns a cancel. */
export function whenSheetsGone(open: () => void): () => void {
  if (leaving === 0) open();
  else waiting.add(open);
  return () => void waiting.delete(open);
}
