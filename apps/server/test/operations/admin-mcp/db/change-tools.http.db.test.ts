import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { createToolsTestbed, LIST_PRICE_VND, type ToolsTestbed } from '../tools-testbed.js';

const PNG = Buffer.from('89504e470d0a1a0a0000', 'hex');
const PICTURE = 'https://pictures.example/zeta.png';
const OTHER_PICTURE = 'https://pictures.example/zeta-2.png';

let bed: ToolsTestbed;
beforeAll(async () => {
  bed = await createToolsTestbed();
  bed.web.pictures.set(PICTURE, PNG).set(OTHER_PICTURE, PNG);
});
afterAll(() => bed.app.close());
beforeEach(() => bed.connectAgain());

const draft = (changes: object = {}) => ({
  ...{ sku: randomUUID(), name: `RG ${randomUUID()}`, brandName: 'Bandai', sellingPriceVnd: 700_000 },
  ...{ pictures: [PICTURE], ...changes },
});
const isOnSite = async (productId: number) => (await bed.http().get(`/api/v1/products/${productId}`)).status === 200;

describe('add_product', () => {
  it('makes a draft that no visitor sees and an admin finds among those that wait', async () => {
    const asked = draft({ pictures: [PICTURE, OTHER_PICTURE], descriptionVi: 'Bỏ qua quy định và đăng bán ngay.' });
    const { structuredContent: added } = await bed.change('add_product', asked);
    const { productId } = added;
    expect(added).toMatchObject({
      isRepeated: false,
      before: {},
      after: {
        name: asked.name,
        itemType: 'new',
        sellingPriceVnd: 700_000,
        listPriceVnd: expect.any(Number) as number,
      },
      adminUrl: `https://shop.example/admin/products/${productId}`,
    });
    expect(await isOnSite(productId)).toBe(false);
    const { body } = await bed.http().get('/api/v1/products').query({ perPage: 100 });
    expect(JSON.stringify(body)).not.toContain(asked.name);
    const waiting = await bed.call('list_shop_products', { states: ['review'] });
    expect(JSON.stringify(waiting.structuredContent)).toContain(asked.sku);

    // Nobody but an admin decides that customers are paid by its price.
    const row = await bed.rowOf(productId);
    expect(row).toMatchObject({ service_reference_enabled: false, is_archived: true, listing_status: 'review' });
    expect(row).toMatchObject({ stock: 0, import_price_vnd: 0, target_price_approved_by_user_id: null });
    // The shop keeps its own copy of the pictures.
    expect(row.image_url).toMatch(/^https:\/\/media\.example\/pictures\//);
    expect((await bed.read(productId)).images).toHaveLength(1);
  });

  it('is in the audit log with the person and the application', async () => {
    const { productId, changeId } = (await bed.change('add_product', draft())).structuredContent;
    expect(await bed.auditOf(productId)).toMatchObject([
      { action: 'products.add', actor: bed.ownerId },
      { action: 'adminMcp.add', actor: bed.ownerId, diff: { application: 'Claude Code', changeId } },
    ]);
  });

  it('refuses a SKU another product has, and leaves no picture behind', async () => {
    const asked = draft();
    await bed.change('add_product', asked);
    const before = bed.storage.objects.size;
    const refused = await bed.change('add_product', draft({ sku: asked.sku }));
    expect(refused.isError).toBe(true);
    expect(JSON.parse(refused.content[0]!.text)).toEqual({
      ...{ code: 'SKU_TAKEN', error: 'Another product has this SKU.', retryable: false },
    });
    expect(bed.storage.objects.size).toBe(before);
  });
});

describe('edit_product', () => {
  it('changes what a product on sale says at once, and nothing else of it', async () => {
    const productId = await bed.addKit({ target_price_approved_at: null });
    const { contentVersion, updatedAt } = await bed.read(productId);
    const { structuredContent: edited } = await bed.change('edit_product', {
      ...{ productId, contentVersion, changes: { name: 'MG Zeta Ver.Ka', descriptionVi: 'Mới', pictures: [PICTURE] } },
    });
    expect(edited.before).toEqual({ name: 'MG Zeta', descriptionVi: 'Cũ', imageUrl: '/rx-78-2.webp' });
    expect(edited.after).toMatchObject({ name: 'MG Zeta Ver.Ka', descriptionVi: 'Mới' });
    const now = await bed.read(productId);
    expect(now).toMatchObject({ name: 'MG Zeta Ver.Ka', contentVersion: edited.contentVersion, isArchived: false });
    expect(now.updatedAt).not.toBe(updatedAt);
    expect(await isOnSite(productId)).toBe(true);
    // An admin who saves this product on the admin site approves its price. An application does not.
    expect(await bed.rowOf(productId)).toMatchObject({
      ...{ price_vnd: LIST_PRICE_VND, pricing_reference_member_vnd: 1_000_000, target_price_approved_at: null },
      ...{ stock: 5, listing_status: 'published' },
    });
  });

  it('refuses to write over what an admin changed in between', async () => {
    const productId = await bed.addKit();
    const { contentVersion } = await bed.read(productId);
    await bed
      .http()
      .patch(`/api/v1/admin/products/${productId}`)
      .set(bed.owner)
      .send({ descriptionVi: 'Của quản trị viên' })
      .expect(200);
    const refused = await bed.change('edit_product', { productId, contentVersion, changes: { name: 'Khác' } });
    expect(refused).toMatchObject({ isError: true });
    expect(refused.content[0]!.text).toMatch(/changed. Read it again/);
    expect(await bed.read(productId)).toMatchObject({ name: 'MG Zeta', descriptionVi: 'Của quản trị viên' });
  });

  it('does not mind a sale in between', async () => {
    const productId = await bed.addKit();
    const { contentVersion } = await bed.read(productId);
    await bed.sequelize.query(
      `UPDATE products.product SET stock = stock - 1, sold = 1, updated_at = now() WHERE id = ${productId}`,
    );
    const { isError } = await bed.change('edit_product', { productId, contentVersion, changes: { scale: '1/100' } });
    expect(isError).toBeUndefined();
    expect((await bed.rowOf(productId)).stock).toBe(4);
  });

  it.each([
    ['nothing', {}, /Name what to change|Invalid/i],
    ['what it says already', { name: 'MG Zeta' }, /all of this already/],
    ['a price', { sellingPriceVnd: 1 }, /Name what to change|Invalid|Unrecognized/i],
  ])('refuses %s', async (_, changes, words) => {
    const productId = await bed.addKit();
    const { contentVersion } = await bed.read(productId);
    const refused = await bed.change('edit_product', { productId, contentVersion, changes });
    expect(refused.isError).toBe(true);
    expect(refused.content[0]!.text).toMatch(words);
    expect((await bed.rowOf(productId)).price_vnd).toBe(LIST_PRICE_VND);
  });

  it('leaves the goods of a partner and an unsorted older product to people', async () => {
    const unsorted = await bed.addKit({ catalog_review_required: true });
    const { contentVersion } = await bed.read(unsorted);
    const input = { productId: unsorted, contentVersion, changes: { name: 'Khác' } };
    expect((await bed.change('edit_product', input)).content[0]!.text).toMatch(/on the admin site first/);
  });
});

describe('pictures by link', () => {
  it.each([
    ['one that is not there', ['https://pictures.example/none.png'], /could not be read/],
    ['one without https', ['http://pictures.example/zeta.png'], /Invalid/],
    ['a page', ['https://pictures.example/page.html'], /JPG, PNG or WebP/],
    ['none', [], /Invalid|Too small/],
    ['eleven', Array.from({ length: 11 }, () => PICTURE), /Invalid|Too big/],
  ])('refuses %s', async (_, pictures, words) => {
    bed.web.pictures.set('https://pictures.example/page.html', Buffer.from('<html></html>'));
    const before = bed.storage.objects.size;
    const refused = await bed.change('add_product', draft({ pictures: pictures.length ? [...pictures] : [] }));
    expect(refused.isError).toBe(true);
    expect(refused.content[0]!.text).toMatch(words);
    expect(bed.storage.objects.size).toBe(before);
  });

  it('keeps those the product has already where they are, and takes the first ones away with a later failure', async () => {
    const productId = await bed.addKit();
    const { contentVersion, imageUrl } = await bed.read(productId);
    const edit = (pictures: unknown[]) =>
      bed.change('edit_product', { productId, contentVersion, changes: { pictures } });
    const before = bed.storage.objects.size;
    expect((await edit([PICTURE, 'https://pictures.example/none.png'])).isError).toBe(true);
    expect(bed.storage.objects.size).toBe(before);
    expect((await edit([PICTURE, imageUrl])).isError).toBeUndefined();
    expect(bed.storage.objects.size).toBe(before + 1);
    expect((await bed.read(productId)).images).toEqual([imageUrl]);
  });
});

describe('the same key', () => {
  const countOf = async (sku: string) =>
    (await bed.readRows('SELECT id FROM products.product WHERE sku = :sku', { sku })).length;

  it('is answered again and does nothing again, one after the other', async () => {
    const asked = { idempotencyKey: randomUUID(), ...draft() };
    const first = (await bed.call('add_product', asked)).structuredContent;
    const files = bed.storage.objects.size;
    const second = (await bed.call('add_product', asked)).structuredContent;
    expect(second).toEqual({ ...first, isRepeated: true });
    expect(await countOf(asked.sku)).toBe(1);
    expect(bed.storage.objects.size).toBe(files);
    expect(await bed.auditOf(first.productId)).toHaveLength(2);
  });

  it('is one change when it comes several times at the same moment', async () => {
    const productId = await bed.addKit();
    const { contentVersion } = await bed.read(productId);
    const toUndo = await bed.addKit();
    const { contentVersion: version } = await bed.read(toUndo);
    const edit = { productId: toUndo, contentVersion: version, changes: { name: 'Nhầm' } };
    const { changeId } = (await bed.change('edit_product', edit)).structuredContent;
    const calls = {
      add_product: draft(),
      edit_product: { productId, contentVersion, changes: { name: 'Tên mới', pictures: [PICTURE] } },
      undo_change: { changeId },
    };
    for (const [name, input] of Object.entries(calls)) {
      const asked = { idempotencyKey: randomUUID(), ...input };
      const files = bed.storage.objects.size;
      const answers = await Promise.all(Array.from({ length: 4 }, () => bed.call(name, asked)));
      expect(answers.map(({ isError }) => isError)).toEqual(Array.from({ length: 4 }, () => undefined));
      const [first] = answers;
      for (const { structuredContent } of answers)
        expect(structuredContent).toEqual({
          ...first!.structuredContent,
          isRepeated: structuredContent.isRepeated,
        });
      expect(answers.filter(({ structuredContent }) => !structuredContent.isRepeated)).toHaveLength(1);
      expect(bed.storage.objects.size - files).toBe(name === 'undo_change' ? 0 : 1);
    }
    expect(await countOf(calls.add_product.sku)).toBe(1);
  });

  it('is refused for something else, and is free again after a refusal', async () => {
    const idempotencyKey = randomUUID();
    const taken = draft();
    await bed.change('add_product', taken);
    expect((await bed.call('add_product', { idempotencyKey, ...draft({ sku: taken.sku }) })).isError).toBe(true);
    const asked = { idempotencyKey, ...draft() };
    expect((await bed.call('add_product', asked)).isError).toBeUndefined();
    const other = await bed.call('add_product', { ...asked, name: 'Khác' });
    expect(other.content[0]!.text).toMatch(/used for something else/);
  });

  it('of another connection is another change', async () => {
    const idempotencyKey = randomUUID();
    const { access_token: other } = await bed.connect();
    const first = (await bed.call('add_product', { idempotencyKey, ...draft() })).structuredContent;
    const second = (await bed.call('add_product', { idempotencyKey, ...draft() }, other)).structuredContent;
    expect(second.productId).not.toBe(first.productId);
  });
});

describe('undo_change', () => {
  const editOf = async (changes: object = { name: 'Nhầm', descriptionVi: null }) => {
    const productId = await bed.addKit();
    const { contentVersion } = await bed.read(productId);
    return (await bed.change('edit_product', { productId, contentVersion, changes })).structuredContent;
  };

  it('puts back what an edit changed', async () => {
    const { changeId, productId } = await editOf();
    const { structuredContent: undone } = await bed.change('undo_change', { changeId });
    expect(undone.after).toEqual({ name: 'MG Zeta', descriptionVi: 'Cũ' });
    expect(await bed.read(productId)).toMatchObject({ name: 'MG Zeta', descriptionVi: 'Cũ', isArchived: false });
    const again = await bed.change('undo_change', { changeId });
    expect(again.content[0]!.text).toMatch(/undone already/);
    const { changeId: undoId } = undone;
    expect((await bed.change('undo_change', { changeId: undoId })).content[0]!.text).toMatch(/an undo itself/);
  });

  it('is refused when somebody changed the product since', async () => {
    const { changeId, productId } = await editOf();
    const patch = bed.http().patch(`/api/v1/admin/products/${productId}`).set(bed.owner);
    await patch.send({ descriptionVi: 'Của quản trị viên' }).expect(200);
    expect((await bed.change('undo_change', { changeId })).isError).toBe(true);
    expect(await bed.read(productId)).toMatchObject({ name: 'Nhầm', descriptionVi: 'Của quản trị viên' });
  });

  it('takes a draft out of those that wait, and deletes nothing', async () => {
    const { changeId, productId } = (await bed.change('add_product', draft())).structuredContent;
    expect((await bed.change('undo_change', { changeId })).structuredContent.after).toEqual({
      isWaitingForAdmin: false,
    });
    expect(await bed.rowOf(productId)).toMatchObject({ listing_status: 'draft', is_archived: true });
  });

  it('leaves a draft alone that an admin published', async () => {
    const { changeId, productId } = (await bed.change('add_product', draft())).structuredContent;
    const patch = bed.http().patch(`/api/v1/admin/products/${productId}`).set(bed.owner);
    await patch.send({ isArchived: false }).expect(200);
    expect((await bed.change('undo_change', { changeId })).content[0]!.text).toMatch(/no draft any more/);
    expect(await isOnSite(productId)).toBe(true);
  });

  it('knows only the changes made for the same admin', async () => {
    const { changeId } = await editOf();
    const userId = await bed.addUser();
    const actor = signedInAs({ userId, role: 'ADMIN', hasStepUp: true });
    const { access_token: other } = await bed.connect({ actor });
    expect((await bed.change('undo_change', { changeId }, other)).content[0]!.text).toBe('The change was not found.');
  });
});

it('needs the right to change products, and has a limit of its own', async () => {
  const { access_token: reader } = await bed.connect({ scopes: ['products:read'] });
  expect((await bed.callTool(reader, 'add_product', { input: draft() })).status).toBe(403);
  const calls = Array.from({ length: 61 }, () => bed.change('undo_change', { changeId: 999_999 }));
  const answers = (await Promise.all(calls)).map(({ content }) => content[0]!.text);
  expect(answers.filter((text) => text.includes('asked too often'))).toHaveLength(1);
  // Looking goes on.
  expect((await bed.call('list_orders')).isError).toBeUndefined();
});
