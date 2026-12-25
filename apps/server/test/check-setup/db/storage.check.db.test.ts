import {
  CreateBucketCommand,
  DeleteObjectCommand,
  ListObjectsV2Command,
  PutBucketCorsCommand,
  PutObjectCommand,
  type S3Client,
} from '@aws-sdk/client-s3';
import type { StartedTestContainer } from 'testcontainers';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { storageChecks } from '../../../src/check-setup/checks/storage.check.js';
import { runChecks } from '../../../src/check-setup/run-checks.js';
import { readSettings } from '#platform/config/read-settings.js';
import { startS3 } from '#test/support/s3.container.js';

let container: StartedTestContainer;
let client: S3Client;
let variables: NodeJS.ProcessEnv;
/** What the host in front of the buckets shows. */
let shownBucket: string | null;

beforeAll(async () => {
  const s3 = await startS3();
  ({ container, client } = s3);
  for (const Bucket of ['files', 'media']) {
    await client.send(new CreateBucketCommand({ Bucket }));
    // The first object of a bucket takes SeaweedFS several seconds, almost as long as a check may.
    await client.send(new PutObjectCommand({ Bucket, Key: 'first', Body: 'x' }));
    await client.send(new DeleteObjectCommand({ Bucket, Key: 'first' }));
  }
  variables = {
    SHOP_PUBLIC_URL: 'https://shop.example',
    MEDIA_PUBLIC_URL: 'https://media.example',
    R2_ENDPOINT: s3.endpoint,
    R2_PRIVATE_BUCKET: 'files',
    R2_PRIVATE_ACCESS_KEY_ID: s3.credentials.accessKeyId,
    R2_PRIVATE_SECRET_ACCESS_KEY: s3.credentials.secretAccessKey,
    R2_PUBLIC_BUCKET: 'media',
    R2_PUBLIC_ACCESS_KEY_ID: s3.credentials.accessKeyId,
    R2_PUBLIC_SECRET_ACCESS_KEY: s3.credentials.secretAccessKey,
  };
  const realFetch = globalThis.fetch;
  vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
    const url = new URL(input);
    if (url.host !== 'media.example') return realFetch(input, init);
    const { Contents: objects = [] } = await list(shownBucket ?? 'media');
    const isThere = shownBucket !== null && objects.some(({ Key: key }) => `/${key}` === url.pathname);
    if (!isThere) return new Response('', { status: 404 });
    return new Response('Tệp thử của lệnh kiểm tra cài đặt; xóa được.');
  });
}, 60_000);
afterAll(async () => {
  vi.unstubAllGlobals();
  await container.stop();
});
beforeEach(async () => {
  shownBucket = 'media';
  await allow('https://shop.example', ['PUT']);
});

const list = (Bucket: string) => client.send(new ListObjectsV2Command({ Bucket }));
const allow = async (origin: string, methods: string[]) => {
  for (const Bucket of ['files', 'media'])
    await client.send(
      new PutBucketCorsCommand({
        Bucket,
        CORSConfiguration: {
          CORSRules: [{ AllowedOrigins: [origin], AllowedMethods: methods, AllowedHeaders: ['content-type'] }],
        },
      }),
    );
};
/** The lines of the public bucket, the private one, and the CORS rules of both. */
const look = async (changes: NodeJS.ProcessEnv = {}): Promise<string[]> => {
  const lines: string[] = [];
  await runChecks(storageChecks, readSettings({ ...variables, ...changes }), (line) => lines.push(line));
  return lines.slice(0, 4);
};
const states = (lines: readonly string[]) => lines.map((line) => line.slice(0, 9).trim());

it('tries both buckets and leaves nothing in them', async () => {
  expect(states(await look())).toEqual(['ĐẠT', 'ĐẠT', 'ĐẠT', 'ĐẠT']);
  for (const bucket of ['files', 'media']) expect((await list(bucket)).Contents).toBeUndefined();
});

it('tells when nobody sees the public files, or everybody the private ones', async () => {
  shownBucket = null;
  expect(states(await look()).slice(0, 2)).toEqual(['LỖI', 'ĐẠT']);
  shownBucket = 'files';
  const lines = await look();
  expect(states(lines).slice(0, 2)).toEqual(['LỖI', 'LỖI']);
  expect(lines[1]).toContain('Ai có địa chỉ cũng đọc được');
});

it('tells when a browser of the shop may not send files', async () => {
  await allow('https://another.example', ['PUT']);
  expect(states(await look()).slice(2)).toEqual(['LỖI', 'LỖI']);
  await allow('https://shop.example', ['GET']);
  const lines = await look();
  expect(states(lines).slice(2)).toEqual(['LỖI', 'LỖI']);
  expect(lines[2]).toMatch(/origin https:\/\/shop\.example, method PUT, header content-type/);
});

it('tells a wrong key without repeating it, and works on with the other bucket', async () => {
  const lines = await look({ R2_PUBLIC_SECRET_ACCESS_KEY: 'not-the-secret-key' });
  expect(states(lines).slice(0, 2)).toEqual(['LỖI', 'ĐẠT']);
  expect(lines[0]).toMatch(/R2_PUBLIC_\*.*Object Read & Write/);
  expect(lines.join()).not.toContain('not-the-secret-key');
});

it('is content without storage, not with half of it', async () => {
  const none = Object.fromEntries(
    Object.keys(variables).map((name) => [name, /^R2|^MEDIA/.test(name) ? '' : undefined]),
  );
  expect(states(await look({ ...none, SHOP_PUBLIC_URL: 'https://shop.example' }))).toEqual(
    Array<string>(4).fill('BỎ TRỐNG'),
  );
  expect((await look({ MEDIA_PUBLIC_URL: '' }))[0]).toMatch(/^LỖI .*MEDIA_PUBLIC_URL/);
});
