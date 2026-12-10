import {
  getAssessment as getAssessmentRoute,
  getFinancialProfile,
  saveFinancialProfile,
} from '@paisaroll/contracts';
import { authOf } from '../../core/auth';
import type { AppDeps } from '../../core/deps';
import type { Router } from '../../core/router';
import { rollOpeningNow, syncCurrentPlan } from '../plan';
import { lockUser } from '../tracker/lock';
import { requestDeletion } from './deletion-hook';
import { assessmentErrors } from './errors';
import {
  getAssessment,
  isUnder18,
  getFinancialProfile as readProfile,
  saveProfileAndAssess,
} from './service';

export function registerAssessmentRoutes(app: Router, deps: AppDeps) {
  app.openapi(getFinancialProfile, async (c) => {
    return c.json(await readProfile(deps.db, authOf(c).userId), 200);
  });

  // A new profile version and assessment on every save (PRD §4.10 rule 7, §14.1 rule 1).
  app.openapi(saveFinancialProfile, async (c) => {
    const { userId } = authOf(c);
    const body = c.req.valid('json');
    // Under 18: nothing is saved, and the account's deletion starts (rule 12; consents §9).
    if (isUnder18(body.answers)) {
      await requestDeletion(deps, userId, 'under_18');
      throw assessmentErrors.under18();
    }
    const saved = await deps.db.transaction(async (tx) => {
      await lockUser(tx, userId);
      const rollOpening = await rollOpeningNow(tx, deps, userId);
      const out = await saveProfileAndAssess(tx, deps, userId, body, {
        ...(rollOpening === null ? {} : { rollOpening }),
      });
      await syncCurrentPlan(tx, deps, userId);
      return out;
    });
    return c.json({ profile: saved.profile, assessment: saved.assessment.body }, 200);
  });

  app.openapi(getAssessmentRoute, async (c) => {
    return c.json(await getAssessment(deps.db, authOf(c).userId), 200);
  });
}
