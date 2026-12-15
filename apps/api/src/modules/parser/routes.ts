import { submitParserCorrections } from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { AppError } from '../../core/errors';
import { authOf } from '../../core/auth';
import type { AppDeps } from '../../core/deps';
import type { Router } from '../../core/router';
import { currentConsents } from '../consents/consent-service';

const { parserCorrections } = schema;

/**
 * POST /parser/corrections (consents.md §4.4; categories.md §9.4): phrase → category corrections
 * the user agreed to share. Only with `parser_improvement` granted; stored with no user link. The
 * contract already refuses digits and @ (amounts, phone numbers, UPI ids, emails); the phrase is
 * stored lower-case with single spaces.
 */
export function registerParserRoutes(app: Router, deps: AppDeps) {
  app.openapi(submitParserCorrections, async (c) => {
    const { userId } = authOf(c);
    const { corrections } = c.req.valid('json');
    const consent = (await currentConsents(deps.db, userId)).find(
      (r) => r.type === 'parser_improvement',
    );
    if (consent?.status !== 'granted') {
      throw new AppError(403, 'consent_required', 'Please allow saving corrections first.');
    }
    const at = deps.clock.now();
    await deps.db.insert(parserCorrections).values(
      corrections.map((r) => ({
        phrase: r.phrase.trim().replace(/\s+/g, ' ').toLowerCase(),
        category: r.category,
        engineVersion: r.engineVersion,
        createdAt: at,
      })),
    );
    return c.body(null, 202);
  });
}
