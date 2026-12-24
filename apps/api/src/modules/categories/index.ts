/** Categories and the category → bucket map (categories.md §5). Public functions for other modules. */
export {
  bucketCategories,
  bucketFor,
  CATEGORIES,
  categoryMapBody,
  defaultBucketOf,
  getRemaps,
  remapsForCycle,
  remapsForCycles,
  replaceRemaps,
  rollUpByBucket,
  type Bucket,
  type Category,
  type Remaps,
} from './service';
export { registerCategoryRoutes } from './routes';
