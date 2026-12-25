/** Quiz answers and assessments (PRD §4.10). Public functions for other modules. */
export { assessmentErrors } from './errors';
export {
  findAssessment,
  getAssessment,
  isQuizTaken,
  knownSalary,
  latestAssessmentRow,
  latestProfile,
  reassess,
  salaryVersions,
  saveSalary,
  type AssessmentTrigger,
  type FinancialAnswers,
  type ProfileRow,
  type SalaryFrom,
} from './service';
export { registerAssessmentRoutes } from './routes';
