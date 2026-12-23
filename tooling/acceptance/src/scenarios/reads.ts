import { readShopRoutes } from '../inventory/shop-routes.ts';
import { type Visitor } from '../recording/shop-under-test.ts';
import { SKU } from './fixtures.ts';
import { type IScenario } from './scenario.interface.ts';

const readersOf = (access: readonly string[]): Visitor[] => {
  if (access.includes('guest')) return ['guest', 'customer'];
  if (access.includes('customer')) return ['customer', 'stranger'];
  return access.includes('staff') ? ['staff', 'admin'] : ['admin'];
};

const LISTS = [
  '/api/products?per_page=5&sort=name',
  '/api/products?brand=Motor%20Nuclear&inStock=true&per_page=5',
  '/api/products?minPrice=500000&maxPrice=700000&condition=new&per_page=5',
  '/api/products?category=khong-co&scale=1/100',
  '/api/products?q=strike&per_page=5',
  '/api/products?page=2&per_page=5',
  '/api/products?per_page=100000',
  '/api/products?page=-1&per_page=abc',
  '/api/shipping/districts?provinceCode=79',
  '/api/shipping/communes?districtCode=760',
];

/** Every page of data without an id, plus one product's pages, as each kind of visitor who may read them. */
export const reads: IScenario = {
  name: '13-reads',
  visitors: ['admin', 'staff', 'customer', 'stranger'],
  run: async (shop) => {
    for (const { method, path, access } of readShopRoutes()) {
      if (method !== 'GET' || /[:*]/.test(path)) continue;
      for (const reader of access.includes('agent') ? [] : readersOf(access)) await shop.get(reader, path);
    }
    for (const list of LISTS) await shop.get('guest', list);

    const product = await shop.productId(SKU.deposit);
    for (const view of ['', '/recommendations', '/reviews']) await shop.get('guest', `/api/products/${product}${view}`);
    await shop.get('guest', '/api/products/999999999');
    await shop.get('guest', `/api/valuation/${product}`);
    await shop.get('customer', `/api/reviews/eligibility/${product}`);
    for (const reader of ['staff', 'admin'] as const) await shop.get(reader, `/api/admin/products/${product}`);
  },
};
