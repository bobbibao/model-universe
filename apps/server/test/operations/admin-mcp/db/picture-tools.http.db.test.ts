import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { UnusedPicturesCleaner } from '#modules/operations/admin-mcp/index.js';
import { createToolsTestbed, type IToolAnswer, type ToolsTestbed } from '../tools-testbed.js';

interface IUploaded {
  readonly url: string;
  readonly mimeType: string;
  readonly sizeBytes: number;
  readonly width: number;
  readonly height: number;
}

let bed: ToolsTestbed;
beforeAll(async () => {
  bed = await createToolsTestbed();
});
afterAll(() => bed.app.close());
beforeEach(() => bed.connectAgain());
afterEach(() => vi.restoreAllMocks());

let hue = 0;
/** Another picture each time, one that really opens. */
const photo = (format: 'jpeg' | 'png' | 'webp' = 'png'): Promise<Buffer> =>
  sharp({ create: { width: 40, height: 20, channels: 3, background: { r: hue++ % 256, g: 40, b: 90 } } })
    .toFormat(format)
    .toBuffer();
/** A file somebody attached, as ChatGPT hands it over. Its link opens the file for everybody, like a password. */
const attach = (content: Buffer | null) => {
  const download_url = `https://files.example/${randomUUID()}?sig=secret`;
  if (content) bed.web.pictures.set(download_url, content);
  return { download_url, file_id: `file_${randomUUID()}`, mime_type: 'image/png', file_name: 'zeta.png' };
};
const upload = (...images: unknown[]) => bed.call('upload_product_images', { images });
const uploadedOf = ({ structuredContent }: IToolAnswer) =>
  (structuredContent as unknown as { readonly images: readonly IUploaded[] }).images;
/** Stored in the shop, by their addresses. */
const send = async (count = 1): Promise<string[]> => {
  const files = [];
  for (let index = 0; index < count; index += 1) files.push(attach(await photo()));
  return uploadedOf(await upload(...files)).map(({ url }) => url);
};
const change = async (productId: number, action: string, pictures: readonly string[], more: object = {}) => {
  const { contentVersion } = await bed.read(productId);
  return bed.change('change_product_pictures', { productId, contentVersion, action, pictures, ...more });
};
const picturesOf = async (productId: number) => {
  const { imageUrl, images } = await bed.read(productId);
  return [imageUrl, ...(images as string[])];
};
const problemOf = ({ isError, content }: IToolAnswer) => {
  expect(isError).toBe(true);
  return JSON.parse(content[0]!.text) as {
    readonly code: string;
    readonly error: string;
    readonly whatNow: string;
    readonly retryable: boolean;
  };
};
const OLD_MAIN = 'https://shop.example/rx-78-2.webp';

describe('upload_product_images', () => {
  it.each([
    ['jpeg', 'jpg'],
    ['png', 'png'],
    ['webp', 'webp'],
  ] as const)('keeps a %s', async (format, extension) => {
    const [image] = uploadedOf(await upload(attach(await photo(format))));
    expect(image).toMatchObject({ mimeType: `image/${format}`, width: 40, height: 20 });
    expect(image!.url).toMatch(new RegExp(`^https://media\\.example/sent/shop\\.example/[0-9a-f]{64}\\.${extension}$`));
    const stored = bed.storage.objects.get(`public/${new URL(image!.url).pathname.slice(1)}`)!;
    expect(stored.length).toBe(image!.sizeBytes);
    expect((await sharp(stored).metadata()).format).toBe(format);
  });

  it('keeps several, in their order', async () => {
    const files = [await photo('jpeg'), await photo('webp'), await photo('png')];
    const images = uploadedOf(await upload(...files.map(attach)));
    expect(images.map(({ mimeType }) => mimeType)).toEqual(['image/jpeg', 'image/webp', 'image/png']);
  });

  it('keeps one file when the same picture comes again, also at the same moment', async () => {
    const content = await photo();
    const before = bed.storage.objects.size;
    const answers = await Promise.all([1, 2, 3].map(() => upload(attach(content))));
    const urls = answers.map((answer) => uploadedOf(answer)[0]!.url);
    expect(new Set(urls).size).toBe(1);
    expect(bed.storage.objects.size).toBe(before + 1);
  });

  it('is in the audit log, without the link to the file', async () => {
    const file = attach(await photo());
    const [image] = uploadedOf(await upload(file));
    const [last] = await bed.readRows<{ actor: number; diff: object }>(
      `SELECT actor_user_id AS actor, diff FROM audit.audit_event
        WHERE action = 'adminMcp.upload' ORDER BY id DESC LIMIT 1`,
    );
    expect(last).toMatchObject({ actor: bed.ownerId, diff: { application: 'Claude Code', urls: [image!.url] } });
    expect(JSON.stringify(last)).not.toContain('secret');
  });

  it.each<[string, () => Promise<unknown>, string]>([
    ['a link that is over', () => Promise.resolve(attach(null)), 'FILE_DOWNLOAD_FAILED'],
    ['a file over 5 MB', () => Promise.resolve(attach(Buffer.alloc(5 * 1024 * 1024 + 1))), 'FILE_TOO_LARGE'],
    ['a document', () => Promise.resolve(attach(Buffer.from('%PDF-1.7 zeta'))), 'UNSUPPORTED_IMAGE_FORMAT'],
    ['only the first bytes of a picture', async () => attach((await photo()).subarray(0, 40)), 'INVALID_IMAGE_CONTENT'],
    [
      'a path on the machine of ChatGPT as its link',
      () => Promise.resolve({ ...attach(null), download_url: '/mnt/data/zeta.webp' }),
      'INVALID_FILE_REFERENCE',
    ],
  ])('refuses %s and keeps nothing of that call', async (_, file, code) => {
    const before = bed.storage.objects.size;
    const good = attach(await photo());
    const answer = await upload(good, await file());
    const problem = problemOf(answer);
    expect(problem).toMatchObject({ code, retryable: false });
    expect(problem.whatNow).not.toBe('');
    expect(answer.content[0]!.text).not.toContain('secret');
    expect(answer.content[0]!.text).not.toContain('files.example');
    expect(bed.storage.objects.size).toBe(before);
  });

  it.each(['chat_upload', '/mnt/data/43f4a1e2-clean.webp'])('says what to send instead of %s', async (file) => {
    const { isError, content } = await upload(file);
    expect(isError).toBe(true);
    expect(content[0]!.text).toMatch(/INVALID_FILE_REFERENCE.*attachment itself/s);
  });

  it('says that the shop failed when the storage does', async () => {
    vi.spyOn(bed.storage, 'save').mockRejectedValueOnce(new Error('no space at https://inside.example'));
    const answer = await upload(attach(await photo()));
    expect(problemOf(answer)).toMatchObject({ code: 'MEDIA_UPLOAD_FAILED', retryable: true });
    expect(answer.content[0]!.text).not.toContain('inside.example');
  });
});

describe('change_product_pictures', () => {
  it('adds behind the others and changes nothing else of the product', async () => {
    const productId = await bed.addKit({ target_price_approved_at: null });
    const [first, second, third] = await send(3);
    await change(productId, 'append', [first!]);
    const before = await bed.rowOf(productId);
    const { structuredContent: added } = await change(productId, 'append', [second!, third!]);
    expect(added).toMatchObject({ productId, before: { images: [first] }, after: { images: [first, second, third] } });
    expect(Object.keys(added.after)).toEqual(['images']);
    expect(await picturesOf(productId)).toEqual([OLD_MAIN, first, second, third]);
    expect({ ...(await bed.rowOf(productId)), updated_at: null }).toEqual({ ...before, updated_at: null });
    const { body } = await bed.http().get(`/api/v1/products/${productId}`).expect(200);
    expect(JSON.stringify(body)).toContain(third);
  });

  it('replaces the main picture and keeps the old one, or drops it but not its file', async () => {
    const productId = await bed.addKit();
    const [first, second] = await send(2);
    await change(productId, 'replace_main', [first!]);
    expect(await picturesOf(productId)).toEqual([first, OLD_MAIN]);
    await change(productId, 'replace_main', [second!], { keepOldMain: false });
    expect(await picturesOf(productId)).toEqual([second, OLD_MAIN]);
    expect(bed.storage.objects.has(`public/${new URL(first!).pathname.slice(1)}`)).toBe(true);
  });

  it('replaces, sorts and takes out', async () => {
    const productId = await bed.addKit();
    const [first, second, third] = await send(3);
    await change(productId, 'append', [first!]);
    await change(productId, 'replace_gallery', [second!, third!]);
    expect(await picturesOf(productId)).toEqual([OLD_MAIN, second, third]);
    await change(productId, 'reorder', [third!, OLD_MAIN, second!]);
    expect(await picturesOf(productId)).toEqual([third, OLD_MAIN, second]);
    await change(productId, 'remove', [OLD_MAIN]);
    expect(await picturesOf(productId)).toEqual([third, second]);
  });

  it('works too when the storage stands behind the domain of the shop, as on staging', async () => {
    const { publicBase } = bed.storage;
    bed.storage.publicBase = 'https://shop.example/mu-media';
    try {
      const productId = await bed.addKit();
      const [first, second] = await send(2);
      const saved = bed.storage.objects.size;
      expect((await change(productId, 'append', [first!, second!])).isError).toBeUndefined();
      await change(productId, 'reorder', [second!, OLD_MAIN, first!]);
      expect(await picturesOf(productId)).toEqual([second, OLD_MAIN, first]);
      expect(bed.storage.objects.size).toBe(saved);
    } finally {
      bed.storage.publicBase = publicBase;
    }
  });

  it('takes a public address too, and is taken back by undo_change', async () => {
    const productId = await bed.addKit();
    bed.web.pictures.set('https://pictures.example/web.png', await photo());
    const { changeId } = (await change(productId, 'append', ['https://pictures.example/web.png'])).structuredContent;
    const [, copy] = await picturesOf(productId);
    expect(copy).toMatch(/^https:\/\/media\.example\/pictures\//);
    expect((await bed.change('undo_change', { changeId })).isError).toBeUndefined();
    expect(await picturesOf(productId)).toEqual([OLD_MAIN]);
  });

  it('does a call that comes again only once, one after the other and at the same moment', async () => {
    const productId = await bed.addKit();
    const { contentVersion } = await bed.read(productId);
    const asked = { idempotencyKey: randomUUID(), productId, contentVersion, action: 'append', pictures: await send() };
    const answers = await Promise.all([1, 2, 3].map(() => bed.call('change_product_pictures', asked)));
    answers.push(await bed.call('change_product_pictures', asked));
    expect(answers.filter(({ structuredContent }) => !structuredContent.isRepeated)).toHaveLength(1);
    expect(await picturesOf(productId)).toEqual([OLD_MAIN, ...asked.pictures]);
    // With another key the product is not the one it read any more.
    const late = await bed.change('change_product_pictures', { ...asked, idempotencyKey: randomUUID() });
    expect(problemOf(late).code).toBe('CONTENT_VERSION_CONFLICT');
  });

  it('lets one of two admins win who change the product at the same time', async () => {
    const productId = await bed.addKit();
    const { contentVersion } = await bed.read(productId);
    const pictures = await send(2);
    const answers = await Promise.all(
      pictures.map((picture) =>
        bed.change('change_product_pictures', { productId, contentVersion, action: 'append', pictures: [picture] }),
      ),
    );
    const [refused, ...others] = answers.filter(({ isError }) => isError);
    expect(others).toEqual([]);
    expect(problemOf(refused!)).toMatchObject({ code: 'CONTENT_VERSION_CONFLICT', retryable: false });
    expect(await picturesOf(productId)).toHaveLength(2);
  });

  it.each([
    ['an address the shop does not have', 'https://media.example/sent/wrong.png', 'INVALID_FILE_REFERENCE'],
    ['a picture that is not there', 'https://pictures.example/none.png', 'FILE_DOWNLOAD_FAILED'],
  ])('refuses %s', async (_, picture, code) => {
    const productId = await bed.addKit();
    expect(problemOf(await change(productId, 'append', [picture])).code).toBe(code);
    expect(await picturesOf(productId)).toEqual([OLD_MAIN]);
  });

  it('knows no product with a wrong id', async () => {
    const input = { productId: 999_999, contentVersion: 'x', action: 'append', pictures: await send() };
    expect(problemOf(await bed.change('change_product_pictures', input)).code).toBe('PRODUCT_NOT_FOUND');
  });

  it('leaves the product as it was when the shop fails, and works with the same picture afterwards', async () => {
    const productId = await bed.addKit();
    const [picture] = await send();
    await bed.sequelize.query(`
      CREATE FUNCTION admin_mcp.fail_for_test() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE 'secret detail'; END $$;
      CREATE TRIGGER fail_for_test BEFORE INSERT ON admin_mcp.product_change
        FOR EACH ROW EXECUTE FUNCTION admin_mcp.fail_for_test();`);
    try {
      const answer = await change(productId, 'append', [picture!]);
      expect(problemOf(answer)).toMatchObject({ code: 'PRODUCT_IMAGE_UPDATE_FAILED', retryable: true });
      expect(answer.content[0]!.text).not.toContain('secret detail');
      expect(await picturesOf(productId)).toEqual([OLD_MAIN]);
    } finally {
      await bed.sequelize.query('DROP FUNCTION admin_mcp.fail_for_test() CASCADE');
    }
    expect((await change(productId, 'append', [picture!])).isError).toBeUndefined();
    expect(await picturesOf(productId)).toEqual([OLD_MAIN, picture]);
  });
});

it('makes a draft with attached pictures, which waits for an admin as before', async () => {
  const [main, other] = await send(2);
  const { structuredContent: added } = await bed.change('add_product', {
    ...{ sku: randomUUID(), name: `RG ${randomUUID()}`, brandName: 'Bandai', sellingPriceVnd: 700_000 },
    pictures: [main, other],
  });
  expect(await picturesOf(added.productId)).toEqual([main, other]);
  expect(await bed.rowOf(added.productId)).toMatchObject({ is_archived: true, listing_status: 'review' });
});

it('needs the right to change products', async () => {
  const { access_token: reader } = await bed.connect({ scopes: ['products:read'] });
  const images = [attach(await photo())];
  const refused = await bed.callTool(reader, 'upload_product_images', { input: { images } });
  expect(refused.status).toBe(403);
  expect(refused.get('WWW-Authenticate')).toMatch(/insufficient_scope.*products:write/);
  expect(bed.web.asked).not.toContain(images[0]!.download_url);
  expect((await bed.callTool(reader, 'change_product_pictures', { input: {} })).status).toBe(403);
});

it('deletes after a day what no product took, but nothing a product showed once or another shop stored', async () => {
  const productId = await bed.addKit();
  const [shown, replaced, unused, young] = await send(4);
  await change(productId, 'append', [replaced!]);
  await change(productId, 'replace_gallery', [shown!]);
  const pathOf = (url: string) => `public/${new URL(url).pathname.slice(1)}`;
  for (const url of [shown!, replaced!, unused!])
    bed.storage.savedAt.set(pathOf(url), new Date(Date.now() - 25 * 60 * 60 * 1000));
  const ofTheRealShop = 'public/sent/real.example/1.png';
  bed.storage.objects.set(ofTheRealShop, await photo());
  bed.storage.savedAt.set(ofTheRealShop, new Date(0));
  const cleaner = bed.app.get(UnusedPicturesCleaner, { strict: false });
  bed.storage.isSetUp = false;
  await cleaner.removeUnused();
  expect(bed.storage.objects.has(pathOf(unused!))).toBe(true);
  bed.storage.isSetUp = true;
  await cleaner.removeUnused();
  expect(bed.storage.objects.has(ofTheRealShop)).toBe(true);
  const left = [shown!, replaced!, unused!, young!].map((url) => bed.storage.objects.has(pathOf(url)));
  expect(left).toEqual([true, true, false, true]);
});
