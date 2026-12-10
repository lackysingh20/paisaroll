/** Categories and the category → bucket map (categories.md §5). Public functions for other modules. */
export {
  bucketFor,
  CATEGORIES,
  categoryMapBody,
  defaultBucketOf,
  getRemaps,
  replaceRemaps,
  rollUpByBucket,
  type Bucket,
  type Category,
  type Remaps,
} from './service';
export { registerCategoryRoutes } from './routes';
