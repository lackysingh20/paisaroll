/**
 * The parser-improvement prompt (consents.md §4.4; journeys J19 step 3): shown once per account,
 * at the first category correction, and only when the server can record the answer (the moment and
 * the notice version from /config are known). Corrections are shared only with the
 * `parser_improvement` consent, as words with no digits or `@` and no user link.
 */
import { ENGINE_VERSION, type CategoryId } from '@paisaroll/engine';
import { useState } from 'react';

import { unwrap } from '@/core/api';
import { consentVersion, useAppConfig } from '@/core/config';
import { useSession } from '@/core/session/SessionProvider';
import { useRemote } from '@/features/spends/data/remote';

import { correctionPhrase } from './model/correction';

const MOMENT = 'parser_prompt';

export interface Correction {
  label: string;
  category: CategoryId;
}

export function useParserImprovement() {
  const { api } = useSession();
  const { config } = useAppConfig();
  const moments = useRemote('voice:moments', (c) => unwrap(c.GET('/me/moments'))).state;
  const consents = useRemote('voice:consents', (c) => unwrap(c.GET('/consents'))).state;
  const [answer, setAnswer] = useState<'allowed' | 'declined' | 'asked' | null>(null);
  const [prompt, setPrompt] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const granted =
    answer === 'allowed' ||
    (consents.kind === 'ready' &&
      consents.data.consents.some(
        (c) => c.type === 'parser_improvement' && c.status === 'granted',
      ));
  const seen = moments.kind === 'ready' ? moments.data.seen.includes(MOMENT) : null;
  const version = consentVersion(config, 'parser_improvement');

  /** The user changed a parsed item's category: ask, the first time ever. */
  function corrected(label: string) {
    if (granted || answer !== null || seen !== false || !version) return;
    if (consents.kind !== 'ready' || !correctionPhrase(label)) return;
    setPrompt(label);
  }

  function recordMoment() {
    void api.PUT('/me/moments/{moment}', { params: { path: { moment: MOMENT } } }).catch(() => {});
  }

  async function allow() {
    if (!version) return;
    setBusy(true);
    try {
      await unwrap(
        api.PUT('/consents/{type}', {
          params: { path: { type: 'parser_improvement' } },
          body: { status: 'granted', documentVersion: version },
        }),
      );
      setAnswer('allowed');
      recordMoment();
    } catch {
      // Not recorded (offline): not asked again on this screen; the next visit can ask again.
      setAnswer('asked');
    } finally {
      setBusy(false);
      setPrompt(null);
    }
  }

  function decline() {
    setAnswer('declined');
    recordMoment();
    setPrompt(null);
  }

  /** On save: shares the corrections of the items kept, best effort (PROPOSED: not queued offline). */
  function share(corrections: readonly Correction[]) {
    if (!granted) return;
    const body = corrections
      .map((c) => ({ phrase: correctionPhrase(c.label), category: c.category }))
      .filter((c): c is { phrase: string; category: CategoryId } => c.phrase !== null)
      .map((c) => ({ ...c, engineVersion: ENGINE_VERSION }));
    if (body.length === 0) return;
    void api.POST('/parser/corrections', { body: { corrections: body } }).catch(() => {});
  }

  return { prompt, busy, corrected, allow, decline, share };
}
