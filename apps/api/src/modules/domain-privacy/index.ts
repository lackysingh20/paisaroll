/**
 * WS6's privacy hooks for WS2's `privacy-requests` job (retention.md §7.3, §8): erase and export a
 * user's data in every WS6 table. Never the internal score (product rule 1).
 */
export { DOMAIN_ERASED_TABLES, eraseUserDomainData } from './erase';
export {
  DOMAIN_EXPORTED_TABLES,
  DOMAIN_NOT_EXPORTED,
  exportUserDomainData,
  LEVEL_EXPLAINED,
} from './export';
