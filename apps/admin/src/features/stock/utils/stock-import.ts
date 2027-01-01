import type { operations } from '@mu/api-client';
import type { LoaderFunctionArgs } from 'react-router';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { loadSuppliers } from '../../products/components/product-fields';

type StockImportPage = operations['StockController_listImports_v1']['responses'][200]['content']['application/json'];
export type StockImport = StockImportPage['items'][number];
export type StockImportRequest = operations['StockController_receive_v1']['requestBody']['content']['application/json'];

export const IMPORTS_PER_PAGE = 10;

const filterId = (raw: string | null): number | undefined => {
  const id = Number(raw);
  return Number.isSafeInteger(id) && id > 0 ? id : undefined;
};

export const loadStockPage = async ({ request }: LoaderFunctionArgs) => {
  const search = new URL(request.url).searchParams;
  const page = filterId(search.get('page')) ?? 1;
  const productId = filterId(search.get('productId'));
  const supplierId = filterId(search.get('supplierId'));
  const [imports, suppliers] = await Promise.all([
    shopApi.GET('/api/v1/admin/stock-imports', {
      params: {
        query: { page, perPage: IMPORTS_PER_PAGE, ...(productId && { productId }), ...(supplierId && { supplierId }) },
      },
    }),
    loadSuppliers(),
  ]);
  return { imports: bodyOf(imports), suppliers, productId, supplierId };
};

export const receiveStock = async (
  body: StockImportRequest,
  header: { readonly 'idempotency-key': string },
): Promise<StockImport> => bodyOf(await shopApi.POST('/api/v1/admin/stock-imports', { params: { header }, body }));
