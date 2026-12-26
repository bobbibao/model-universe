import sharp from 'sharp';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { addProduct } from '#test/fakes/product-rows.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { insertRow } from '#test/support/insert-row.js';
import { type MarketingTestbed, startMarketing } from '../marketing-testbed.js';

const OWN = 'https://media.example/pictures/own.png';
const REMOTE = 'https://elsewhere.example/box.png';
const DRAWN = /^https:\/\/media\.example\/shared\/[0-9a-f]{64}\.jpg$/;
const PLAIN_TEXT = { isEnabled: true, text: 'new {gia}', size: 'm', placements: [] };

let bed: MarketingTestbed;
let productId: number;
beforeAll(async () => {
  bed = await startMarketing();
  productId = await addProduct(bed.sequelize, { sku: 'KIT-1', image_url: OWN, price_vnd: 550_000 });
  await insertRow(bed.sequelize, 'products.product_image', {
    product_id: productId,
    url: REMOTE,
    created_at: new Date(),
    updated_at: new Date(),
  });
  const picture = (background: string) =>
    sharp({ create: { width: 200, height: 150, channels: 3, background } })
      .png()
      .toBuffer();
  await bed.storage.save('public', 'pictures/own.png', await picture('#203040'));
  bed.remotePhotos.set(REMOTE, await picture('#403020'));
});
afterAll(() => bed.app.close());
beforeEach(async () => {
  await bed.reset();
  await bed.sequelize.query('TRUNCATE marketing.product_photo_text');
  await bed.sequelize.query('UPDATE products.product SET price_vnd = 550000');
});

const path = (rest: string, id = productId) => `products/${id}/${rest}`;
const posted = (photoUrl: string) => bed.get(path('posted-photo')).query({ photoUrl }).redirects(0);
const POST = { name: 'Hello', channel: 'facebook', message: 'New kits', skus: ['KIT-1'], mediaKeys: ['product:KIT-1'] };
const publish = async (content: object): Promise<readonly string[]> => {
  const { id } = (await bed.post('drafts', content)).body as { id: number };
  expect((await bed.post(`drafts/${id}/publish`)).status).toBe(200);
  return bed.page.posts.at(-1)?.imageUrls ?? [];
};

describe('the text on the photos of a product', () => {
  it('is only for admins', async () => {
    const url = `/api/v1/admin/marketing/${path('photo-text')}`;
    expect((await bed.http().get(url)).status).toBe(401);
    const staff = signedInAs({ userId: 3, role: 'STAFF' });
    expect((await bed.http().get(url).set(staff)).status).toBe(403);
  });

  it('starts with the price, and is kept as an admin wrote it', async () => {
    const first = await bed.get(path('photo-text'));
    expect(first.body).toEqual({ ...PLAIN_TEXT, priceText: '550k', photos: [OWN, REMOTE] });

    const placement = { photoUrl: REMOTE, x: 0.5, y: 0.8, scale: 1.5, angle: -10 };
    const gone = { ...placement, photoUrl: 'https://media.example/pictures/gone.png' };
    const text = { isEnabled: true, text: 'full box\r\n{gia}', size: 'l', placements: [placement, gone] };
    const saved = await bed.put(path('photo-text'), text);
    expect(saved.status).toBe(200);
    expect(saved.body).toMatchObject({ text: 'full box\n{gia}', size: 'l', placements: [placement] });
    expect((await bed.get(path('photo-text'))).body).toEqual(saved.body);
  });

  it('is refused when it is too long, and for a product there is not', async () => {
    for (const text of ['x'.repeat(121), 'a\nb\nc\nd\ne'])
      expect((await bed.put(path('photo-text'), { ...PLAIN_TEXT, text })).status).toBe(400);
    expect((await bed.put(path('photo-text', 999_999), PLAIN_TEXT)).status).toBe(404);
    expect((await bed.get(path('photo-text', 999_999))).status).toBe(404);
  });

  it('gets a place of its own on a photo of the product, and on no other', async () => {
    const ask = (photoUrl: string) => bed.post(path('photo-text/place'), { photoUrl, text: 'new {gia}', size: 'm' });
    const place = await ask(OWN);
    expect(place.status).toBe(200);
    expect(place.body).toMatchObject({ x: 0.5 });
    expect((await ask('https://media.example/pictures/other.png')).status).toBe(404);
    expect((await posted('https://media.example/pictures/other.png')).status).toBe(404);
  });
});

describe('a post', () => {
  it('shows the photos with the price of the day on them, those of other sites too', async () => {
    const [{ id: imageId } = { id: 0 }] = await bed.select<{ id: number }>('SELECT id FROM products.product_image');
    const [own, remote] = await publish({ ...POST, mediaKeys: ['product:KIT-1', `image:${imageId}`] });
    expect(own).toMatch(DRAWN);
    expect(remote).toMatch(DRAWN);
    expect(own).not.toBe(remote);
    // The preview is the very picture that is posted.
    expect((await posted(OWN)).headers.location).toBe(own);
    const drawn = bed.storage.objects.get(`public/${new URL(own ?? '').pathname.slice(1)}`);
    expect(await sharp(drawn).metadata()).toMatchObject({ width: 200, height: 150, format: 'jpeg' });

    await bed.sequelize.query('UPDATE products.product SET price_vnd = 500000');
    expect((await publish(POST))[0]).not.toBe(own);
  });

  it('shows the photo itself without a text, or when it cannot be drawn', async () => {
    await bed.put(path('photo-text'), { ...PLAIN_TEXT, isEnabled: false });
    expect(await publish(POST)).toEqual([OWN]);
    await bed.put(path('photo-text'), { ...PLAIN_TEXT, text: ' ' });
    expect(await publish(POST)).toEqual([OWN]);
    await bed.put(path('photo-text'), PLAIN_TEXT);
    const picture = bed.storage.objects.get('public/pictures/own.png')!;
    await bed.storage.save('public', 'pictures/own.png', Buffer.from('no picture'));
    expect(await publish(POST)).toEqual([OWN]);
    await bed.storage.save('public', 'pictures/own.png', picture);
  });
});
