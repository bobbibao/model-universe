import type { operations } from '@mu/api-client';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';

export type Category =
  operations['AdminCategoriesController_list_v1']['responses'][200]['content']['application/json'][number];

export const loadCategories = async (): Promise<readonly Category[]> =>
  bodyOf(await shopApi.GET('/api/v1/admin/categories'));
