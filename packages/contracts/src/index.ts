import { buildDocument } from './openapi';
import * as account from './routes/account';
import * as assessment from './routes/assessment';
import * as auth from './routes/auth';
import * as billing from './routes/billing';
import * as entries from './routes/entries';
import * as extras from './routes/extras';
import * as goals from './routes/goals';
import * as insights from './routes/insights';
import * as platform from './routes/platform';
import * as privacy from './routes/privacy';
import * as rewards from './routes/rewards';
import * as statements from './routes/statements';
import * as tracker from './routes/tracker';

export * from './common';
export * from './routes/account';
export * from './routes/assessment';
export * from './routes/auth';
export * from './routes/billing';
export * from './routes/entries';
export * from './routes/extras';
export * from './routes/goals';
export * from './routes/insights';
export * from './routes/platform';
export * from './routes/privacy';
export * from './routes/rewards';
export * from './routes/statements';
export * from './routes/tracker';
export { CONTRACTS_VERSION } from './openapi';

/** Every route of the app API (api.paisaroll.com), in document order. */
export const appRoutes = [
  platform.getHealth,
  platform.getConfig,
  extras.countFunnelStep,
  auth.sendOtp,
  auth.verifyOtp,
  auth.refreshTokens,
  auth.logout,
  account.getMe,
  account.updateMe,
  account.changePhone,
  extras.listMoments,
  extras.markMomentSeen,
  account.listConsents,
  account.setConsent,
  account.listDevices,
  account.registerPushToken,
  extras.getNotificationPrefs,
  extras.setNotificationPrefs,
  privacy.requestExport,
  privacy.getExport,
  privacy.requestDeletion,
  privacy.cancelDeletion,
  extras.sendWebDeletionOtp,
  extras.requestWebDeletion,
  billing.getEntitlements,
  billing.revenuecatWebhook,
  assessment.getFinancialProfile,
  assessment.saveFinancialProfile,
  assessment.getAssessment,
  assessment.getCurrentPlan,
  assessment.listPlanHistory,
  tracker.getTrackerProfile,
  tracker.saveTrackerProfile,
  tracker.getTrackerSummary,
  tracker.updateBalance,
  tracker.listCycles,
  tracker.getCategoryMap,
  tracker.setCategoryMap,
  entries.pushEntries,
  entries.pullEntries,
  entries.listCycleEntries,
  extras.submitParserCorrections,
  goals.listGoals,
  goals.createGoal,
  goals.updateGoal,
  goals.deleteGoal,
  goals.listGoalDeposits,
  goals.createGoalDeposit,
  goals.listBills,
  goals.createBill,
  goals.updateBill,
  goals.deleteBill,
  goals.markBillPaid,
  goals.skipBill,
  statements.uploadStatement,
  statements.applyStatement,
  statements.listStatements,
  statements.deleteStatementData,
  insights.getInsightsSummary,
  insights.getTodayInsight,
  insights.getDayMap,
  insights.getBucketYear,
  insights.getMoneyType,
  insights.getReportCard,
  insights.getMonthlyRead,
  insights.listMonthlyReads,
  rewards.getStreak,
  rewards.buyStreakFreeze,
  rewards.getCoins,
  rewards.listCoinHistory,
  rewards.listPendingCoins,
  rewards.listBadges,
  rewards.listThemes,
  rewards.buyTheme,
  rewards.selectTheme,
  rewards.getReferrals,
  rewards.getCurrentCheckin,
  rewards.completeCheckin,
] as const;

export function buildAppOpenApiDocument() {
  return buildDocument({
    title: 'PaisaRoll API',
    description:
      'App API for the PaisaRoll Android and iOS app. Money is integer paise. ' +
      'No response ever carries the internal score, weights, thresholds or a numeric level.',
    server: 'https://api.paisaroll.com',
    routes: appRoutes,
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
    },
  });
}
