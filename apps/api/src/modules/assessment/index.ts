/** Quiz answers and assessments (PRD §4.10). Public functions for other modules. */
export {
  getAssessment,
  isQuizTaken,
  knownSalary,
  latestAssessmentRow,
  latestProfile,
  reassess,
  saveSalary,
  type AssessmentTrigger,
  type FinancialAnswers,
  type ProfileRow,
} from './service';
export { registerAssessmentRoutes } from './routes';
