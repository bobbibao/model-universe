// @vitest-environment node
import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { factsOf } from '@/features/showcase/utils/photo-facts';
import { getShowcasePhotos } from '@/features/showcase/utils/showcase-photos';
import { productOf } from './fake-shop-api';

const MEDIA = 'https://media.example';
const pictureOf = (width: number, height: number, background: string): Promise<Buffer> =>
  sharp({ create: { width, height, channels: 3, background } })
    .png()
    .toBuffer();

const PRODUCTS = [
  productOf({ id: 1, name: 'Supplier picture', imageUrl: 'https://supplier.example/a.png' }),
  productOf({ id: 2, name: 'White backdrop', imageUrl: `${MEDIA}/white.png` }),
  productOf({ id: 3, name: 'Small', imageUrl: `${MEDIA}/small.png` }),
  productOf({ id: 4, name: 'Dark', imageUrl: `${MEDIA}/dark.png` }),
  productOf({ id: 5, name: 'Sold out', imageUrl: `${MEDIA}/gone.png`, stock: 0 }),
];

beforeEach(async () => {
  const pictures = new Map([
    ['/white.png', await pictureOf(900, 900, '#ffffff')],
    ['/small.png', await pictureOf(300, 300, '#102a43')],
    ['/dark.png', await pictureOf(700, 700, '#102a43')],
    ['/large.png', await pictureOf(1000, 1200, '#102a43')],
  ]);
  vi.stubEnv('MEDIA_PUBLIC_URL', `${MEDIA}/`);
  vi.stubGlobal('fetch', (target: Request | string) => {
    const { host, pathname, searchParams } = new URL(typeof target === 'string' ? target : target.url);
    if (host === 'media.example') return Promise.resolve(new Response(new Uint8Array(pictures.get(pathname) ?? [])));
    if (pathname === '/api/v1/products') {
      const items = searchParams.get('isFeatured') === 'true' ? [] : PRODUCTS;
      return Promise.resolve(Response.json({ items, page: 1, perPage: 60, total: items.length }));
    }
    const product = PRODUCTS.find(({ id }) => pathname.endsWith(`/${String(id)}`));
    const images = product?.id === 3 ? [`${MEDIA}/large.png`] : [];
    return Promise.resolve(Response.json({ ...product, images }));
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('the photos of the shop', () => {
  it('judges a photo by its size and its edge', async () => {
    expect(await factsOf(await pictureOf(300, 200, '#ffffff'))).toEqual({ width: 300, height: 200, isLight: true });
    expect((await factsOf(await pictureOf(300, 200, '#102a43'))).isLight).toBe(false);
  });

  it('shows none while the address of the uploads is unknown', async () => {
    vi.stubEnv('MEDIA_PUBLIC_URL', '');
    expect(await getShowcasePhotos(3)).toEqual([]);
  });

  it('starts with the largest dark photo, then dark ones before white ones, of models in stock', async () => {
    expect(await getShowcasePhotos(9)).toEqual([
      { src: `${MEDIA}/large.png`, alt: 'Small', href: '/san-pham/product-3' },
      { src: `${MEDIA}/dark.png`, alt: 'Dark', href: '/san-pham/product-4' },
      { src: `${MEDIA}/white.png`, alt: 'White backdrop', href: '/san-pham/product-2' },
    ]);
  });
});
