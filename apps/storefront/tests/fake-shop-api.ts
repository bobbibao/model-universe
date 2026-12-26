import { vi } from 'vitest';
import type { ProductCardView, ProductUnitView, PublicCategory } from '@/features/catalog/utils/data';
import type { SaleEvent } from '@/features/sales/utils/data';

export const CATEGORIES: readonly PublicCategory[] = [
  { id: 1, name: 'Mô hình Gunpla', slug: 'mo-hinh-gunpla', productCount: 2 },
  { id: 2, name: '[DEV] Test', slug: 'dev-test', productCount: 3 },
  { id: 3, name: 'Mô hình Moshow', slug: 'mo-hinh-moshow', productCount: 0 },
];

export const productOf = (values: Partial<ProductUnitView> & { readonly id: number }): ProductUnitView => ({
  uuid: `00000000-0000-4000-8000-${String(values.id).padStart(12, '0')}`,
  slug: `product-${String(values.id)}`,
  name: 'MG RX-78-2',
  brandName: 'Bandai',
  modelCode: 'RX-78-2',
  scale: '1/100',
  category: { id: 1, name: 'Mô hình Gunpla', slug: 'mo-hinh-gunpla' },
  partnerId: null,
  modelFamilyId: null,
  itemType: 'new',
  conditionNodeIds: [],
  conditionLabels: [],
  conditionPercent: null,
  assemblyState: 'unassembled',
  imageUrl: '/uploads/rx-78.webp',
  stock: 3,
  sold: 1,
  rating: 0,
  reviewCount: 0,
  isFeatured: false,
  salesChannel: 'web',
  listPriceVnd: 1_000_000,
  isListPriceVerified: true,
  salePriceVnd: 1_000_000,
  discountPercent: 0,
  discountEndsAt: null,
  saleEventId: null,
  updatedAt: '2026-12-01T02:00:00.000Z',
  sku: `SKU-${String(values.id)}`,
  conditionNote: null,
  boxCondition: null,
  includedAccessories: [],
  missingAccessories: [],
  defects: [],
  images: ['/uploads/rx-78.webp'],
  isHoldable: false,
  ...values,
});

/** One model in two conditions, and a kit on sale. */
export const RX_78 = productOf({ id: 10, slug: 'mg-rx-78-2-new', modelFamilyId: 5 });
export const RX_78_USED = productOf({
  id: 11,
  slug: 'mg-rx-78-2-2hand',
  modelFamilyId: 5,
  updatedAt: '2026-12-20T02:00:00.000Z',
  itemType: 'preowned',
  conditionPercent: 90,
  assemblyState: 'assembled',
  missingAccessories: ['Beam saber'],
  listPriceVnd: 700_000,
  salePriceVnd: 700_000,
  stock: 0,
});
export const ON_SALE = productOf({
  id: 12,
  slug: 'motor-nuclear-ao-bing',
  name: 'Motor Nuclear Ao Bing',
  salePriceVnd: 800_000,
  discountPercent: 20,
});
const PRODUCTS = [RX_78, RX_78_USED, ON_SALE];

const cardOf = (product: ProductUnitView): ProductCardView => product;
const pageOf = (key: string) => {
  const product = PRODUCTS.find(({ id, slug, uuid }) => [String(id), slug, uuid].includes(key));
  return (
    product && {
      ...product,
      ...{ description: 'A kit', descriptionEn: null, descriptionVi: 'Một bộ kit', weight: null, dimensions: null },
      products: PRODUCTS.filter(({ id, modelFamilyId }) =>
        product.modelFamilyId === null ? id === product.id : modelFamilyId === product.modelFamilyId,
      ),
    }
  );
};

const hour = 3_600_000;
export const saleEventOf = (id: number, status: 'running' | 'upcoming' | 'ended', startsIn: number): SaleEvent => ({
  id,
  kind: 'manual',
  title: `Sale ${String(id)}`,
  description: '',
  status,
  startsAt: new Date(Date.now() + startsIn * hour).toISOString(),
  endsAt: new Date(Date.now() + (startsIn + 50) * hour).toISOString(),
  maximumPercent: 20,
  products:
    status === 'ended'
      ? []
      : [
          {
            ...{
              id: 12,
              slug: 'motor-nuclear-ao-bing',
              name: 'Motor Nuclear Ao Bing',
              sku: 'SKU-12',
              stock: 3,
              salesChannel: 'web',
            },
            ...{
              brandName: 'Motor Nuclear',
              scale: '1/72',
              rating: 0,
              reviewCount: 0,
              imageUrl: '/uploads/ao-bing.webp',
            },
            ...{ condition: 'new', conditionLabels: [], listPriceVnd: 1_000_000, discountPercent: 20 },
            salePriceVnd: status === 'running' ? 800_000 : 1_000_000,
          },
        ],
});
const EVENTS = [saleEventOf(1, 'running', -10), saleEventOf(2, 'upcoming', 24), saleEventOf(3, 'ended', -100)];

const answerTo = ({ pathname, searchParams }: URL): unknown => {
  const [, , , resource, key, detail] = pathname.split('/');
  if (resource === 'categories') return CATEGORIES;
  if (resource === 'condition-types' || resource === 'condition-nodes') return [];
  if (resource === 'sales')
    return key ? EVENTS.find(({ id }) => String(id) === key) : EVENTS.filter(({ status }) => status === 'running');
  if (resource === 'sellers') return key === '4' ? { id: 4, displayName: 'Kệ Gundam An' } : undefined;
  if (resource !== 'products') return undefined;
  if (key === 'filters')
    return { brandNames: ['Bandai'], scales: ['1/100'], minListPriceVnd: 0, maxListPriceVnd: 1_000_000 };
  if (detail === 'reviews')
    return { items: [], page: 1, perPage: 5, total: 0, ratingCounts: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } };
  if (detail === 'related') return [{ product: cardOf(ON_SALE), reason: 'brand' }];
  if (key) return pageOf(key);
  const perPage = Number(searchParams.get('perPage'));
  const page = Number(searchParams.get('page') ?? 1);
  return { items: PRODUCTS.slice((page - 1) * perPage, page * perPage), page, perPage, total: PRODUCTS.length };
};

/** Answers as the new server does; the returned mock knows what was asked. */
export const stubShopApi = () => {
  const fetchMock = vi.fn((request: Request) => {
    const answer = answerTo(new URL(request.url));
    return Promise.resolve(
      answer === undefined
        ? Response.json({ error: 'Not found.', code: 'not_found' }, { status: 404 })
        : Response.json(answer),
    );
  });
  vi.stubGlobal('fetch', fetchMock);
  return { askedFor: () => fetchMock.mock.calls.map(([{ url }]) => url.replace('http://localhost:3000/api/v1/', '')) };
};

export const stubShopApiFailure = (status = 503): void => {
  vi.stubGlobal('fetch', () => Promise.resolve(Response.json({ error: 'Down.', code: 'unavailable' }, { status })));
};
