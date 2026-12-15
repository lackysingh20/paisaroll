/** Bills and EMIs (PRD §6.16–6.17). Public functions for other modules. */
export { billState, unpaidDueDates, type BillTerms } from './occurrences';
export { registerBillRoutes } from './routes';
export {
  billsDueOn,
  createStatementBills,
  deleteStatementBills,
  unpaidBillsDue,
  unpaidBillName,
  unpaidBillsList,
} from './service';
