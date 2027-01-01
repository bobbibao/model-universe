import { createHash, randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { buffer } from 'node:stream/consumers';
import { CreateBucketCommand, S3Client } from '@aws-sdk/client-s3';
import { GenericContainer, type StartedTestContainer, Wait } from 'testcontainers';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { copyFiles, type ICopyFilesOptions } from '#database/load/copy-files.js';
import { loadShop } from '#database/load/load-shop.js';
import type { StorageArea } from '#common/application/object-storage.interface.js';
import { S3ObjectStorage } from '#platform/storage/s3.object-storage.js';
import { png } from '#test/fakes/pictures.js';
import { createDatabase } from '#test/support/test-environment.js';
import { createOldShop, query } from './old-shop.js';

const SHOP = 'https://shop.example';
const MEDIA = 'https://media.example';
const contract = png('contract');
const [contractKey, goneKey, changedKey] = [`${randomUUID()}.png`, `${randomUUID()}.png`, `${randomUUID()}.png`];
const sha256 = (content: Buffer) => createHash('sha256').update(content).digest('hex');

let container: StartedTestContainer;
let folder: string;
let sourceUrl: string;
let options: ICopyFilesOptions;
beforeAll(async () => {
  const credentials = { accessKeyId: 'accessKey1', secretAccessKey: 'verySecretKey1' };
  const identity = { name: 'server', credentials: [{ accessKey: 'accessKey1', secretKey: 'verySecretKey1' }] };
  container = await new GenericContainer('chrislusf/seaweedfs:4.59')
    .withCopyContentToContainer([
      {
        content: JSON.stringify({ identities: [{ ...identity, actions: ['Admin', 'Read', 'Write', 'List'] }] }),
        target: '/etc/s3.json',
      },
    ])
    .withCommand(['server', '-dir=/data', '-s3', '-s3.config=/etc/s3.json'])
    .withExposedPorts(8333)
    .withWaitStrategy(Wait.forLogMessage(/Start Seaweed S3 API Server/))
    .start();
  const endpoint = `http://${container.getHost()}:${container.getMappedPort(8333)}`;
  const client = new S3Client({ region: 'us-east-1', endpoint, forcePathStyle: true, credentials });
  for (const Bucket of ['files', 'media']) await client.send(new CreateBucketCommand({ Bucket }));

  folder = await mkdtemp(join(tmpdir(), 'old-shop-'));
  for (const [path, content] of Object.entries({
    'uploads/products/front.webp': png('front'),
    'uploads/2023/mô hình 1.png': png('spaces'),
    'uploads/reviews/box.mp4': png('video'),
    'uploads/products/notes.txt': png('no picture'),
    'images/catalog/empty.svg': png('empty'),
    [`evidence/${contractKey}`]: contract,
    [`evidence/${changedKey}`]: png('something else'),
  })) {
    await mkdir(dirname(join(folder, path)), { recursive: true });
    await writeFile(join(folder, path), content);
  }

  const shop = await createOldShop();
  sourceUrl = shop.url;
  const product = (id: number, imageUrl: string) =>
    shop.insertRow('product', {
      ...{ id: String(id), uuid: 'gen_random_uuid()', slug: `'${id}'`, sku: `'${id}'` },
      imageUrl: `'${imageUrl}'`,
    });
  const evidence = (id: number, diskKey: string, content: Buffer) =>
    shop.insertRow('commerce_evidence', {
      ...{ id: String(id), diskKey: `'${diskKey}'`, sha256: `'${sha256(content)}'`, purpose: `'pawn'` },
      ...{ mimeType: `'image/png'`, sizeBytes: String(content.length) },
    });
  await query(
    sourceUrl,
    [
      shop.insertRow('user'),
      product(1, '/uploads/products/front.webp'),
      product(2, `${SHOP}/uploads/2023/m%C3%B4%20h%C3%ACnh%201.png`),
      product(3, '/uploads/products/gone.webp'),
      product(4, 'https://elsewhere.example/uploads/products/front.webp'),
      product(5, '/images/catalog/empty.svg'),
      shop.insertRow('review', {
        title: `'/uploads/products/front.webp'`,
        media: `'[{"type": "video", "url": "/uploads/reviews/box.mp4", "name": "box.mp4"}]'`,
      }),
      evidence(1, contractKey, contract),
      evidence(2, goneKey, contract),
      evidence(3, changedKey, contract),
    ].join('\n'),
  );
  const databaseUrl = await createDatabase();
  await loadShop({ sourceUrl, targetUrl: databaseUrl, shouldReplace: false });
  options = {
    databaseUrl,
    shopUrl: SHOP,
    folders: { uploads: join(folder, 'uploads'), images: join(folder, 'images'), evidence: join(folder, 'evidence') },
    storage: {
      endpoint,
      publicUrl: MEDIA,
      buckets: { private: { name: 'files', ...credentials }, public: { name: 'media', ...credentials } },
    },
  };
}, 90_000);
afterAll(async () => {
  await Promise.all([container.stop(), rm(folder, { recursive: true, force: true })]);
});

const stored = async (area: StorageArea, key: string) => {
  const object = await new S3ObjectStorage(options.storage).read(area, key);
  return object && buffer(object.content);
};
const PROBLEMS = {
  brokenEvidence: [
    { id: 2, problem: 'missing' },
    { id: 3, problem: 'changed' },
  ],
  missingFiles: ['/uploads/products/gone.webp'],
};
const addresses = () => query(options.databaseUrl, 'select image_url from products.product order by id');
const NEW_ADDRESSES = [
  { image_url: `${MEDIA}/uploads/products/front.webp` },
  { image_url: `${MEDIA}/uploads/2023/m%C3%B4%20h%C3%ACnh%201.png` },
  { image_url: '/uploads/products/gone.webp' },
  { image_url: 'https://elsewhere.example/uploads/products/front.webp' },
  { image_url: `${MEDIA}/images/catalog/empty.svg` },
];

it('copies public files and evidence into their buckets and lets the rows point there', async () => {
  expect(await copyFiles(options)).toEqual({ copied: 5, alreadyThere: 0, rewrittenRows: 4, ...PROBLEMS });

  expect(await stored('public', 'uploads/products/front.webp')).toEqual(png('front'));
  expect(await stored('public', 'uploads/2023/mô hình 1.png')).toEqual(png('spaces'));
  expect(await stored('public', 'uploads/products/notes.txt')).toBeNull();
  const files = 'select id, key from media.media_object where id = 1';
  expect(await query(options.databaseUrl, files)).toEqual([{ id: 1, key: `evidence/${contractKey}` }]);
  expect(await stored('private', `evidence/${contractKey}`)).toEqual(contract);
  expect(await stored('private', `evidence/${changedKey}`)).toBeNull();
  expect(await stored('public', `evidence/${contractKey}`)).toBeNull();

  expect(await addresses()).toEqual(NEW_ADDRESSES);
  expect(await query(options.databaseUrl, 'select title, media from engagement.review')).toEqual([
    {
      title: '/uploads/products/front.webp',
      media: [{ type: 'video', url: `${MEDIA}/uploads/reviews/box.mp4`, name: 'box.mp4' }],
    },
  ]);
});

it('sends only what changed when it runs again', async () => {
  await writeFile(join(folder, 'uploads/products/front.webp'), png('FRONT'));
  expect(await copyFiles(options)).toEqual({ copied: 1, alreadyThere: 4, rewrittenRows: 0, ...PROBLEMS });
  expect(await stored('public', 'uploads/products/front.webp')).toEqual(png('FRONT'));
});

it('writes the addresses again after another load', async () => {
  await loadShop({ sourceUrl, targetUrl: options.databaseUrl, shouldReplace: true });
  expect(await copyFiles(options)).toEqual({ copied: 0, alreadyThere: 5, rewrittenRows: 4, ...PROBLEMS });
  expect(await addresses()).toEqual(NEW_ADDRESSES);
});
