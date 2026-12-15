/** Bills and EMIs (PRD §6.16–6.17). Public functions for other modules. */
export { billState, unpaidDueDates, type BillTerms } from './occurrences';
export { registerBillRoutes } from './routes';
export {
  createStatementBills,
  deleteStatementBills,
  unpaidBillsDue,
  unpaidBillsList,
} from './service';
