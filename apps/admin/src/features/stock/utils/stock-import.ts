import type { operations } from '@mu/api-client';
import type { LoaderFunctionArgs } from 'react-router';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { loadSuppliers } from '../../products/components/product-fields';

type StockImportPage = operations['StockController_listImports_v1']['responses'][200]['content']['application/json'];
export type StockImport = StockImportPage['items'][number];
export type StockImportRequest = operations['StockController_receive_v1']['requestBody']['content']['application/json'];

export const IMPORTS_PER_PAGE = 10;

export const loadStockPage = async ({ request }: LoaderFunctionArgs) => {
  const page = Math.max(1, Math.trunc(Number(new URL(request.url).searchParams.get('page'))) || 1);
  const [imports, suppliers] = await Promise.all([
    shopApi.GET('/api/v1/admin/stock-imports', { params: { query: { page, perPage: IMPORTS_PER_PAGE } } }),
    loadSuppliers(),
  ]);
  return { imports: bodyOf(imports), suppliers };
};

export const receiveStock = async (
  body: StockImportRequest,
  header: { readonly 'idempotency-key': string },
): Promise<StockImport> => bodyOf(await shopApi.POST('/api/v1/admin/stock-imports', { params: { header }, body }));
