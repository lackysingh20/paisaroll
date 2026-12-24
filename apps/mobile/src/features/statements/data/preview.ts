/**
 * What an upload found (`POST /statements` → StatementPreview), kept in memory for the pattern and
 * review screens. The server sends it once and has no route to fetch it again, so it lasts for this
 * app session only; the screens ask for a new upload when it's gone.
 */
import type { components } from '@/core/api';

export type StatementPreview = components['schemas']['StatementPreview'];

const previews = new Map<string, StatementPreview>();

export function keepPreview(preview: StatementPreview): void {
  previews.set(preview.statementId, preview);
}

export function previewOf(id: string | undefined): StatementPreview | undefined {
  return id ? previews.get(id) : undefined;
}

/** Applied statements can't be applied again (409), so their findings are let go. */
export function forgetPreview(id: string): void {
  previews.delete(id);
}

/** A session ended: what its statements showed goes too (`useForgetUser`). */
export function forgetPreviews(): void {
  previews.clear();
}

/** For tests. */
export function resetPreviewsForTests(): void {
  previews.clear();
}
