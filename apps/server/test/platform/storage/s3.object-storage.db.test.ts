import { buffer } from 'node:stream/consumers';
import { CreateBucketCommand, S3Client } from '@aws-sdk/client-s3';
import { GenericContainer, type StartedTestContainer, Wait } from 'testcontainers';
import { afterAll, beforeAll, expect, it } from 'vitest';
import type { S3Options } from '#platform/storage/s3-options.interface.js';
import { S3ObjectStorage } from '#platform/storage/s3.object-storage.js';
import { png } from '#test/fakes/pictures.js';

/** SeaweedFS has the S3 interface and checks every signature, like R2. */
let container: StartedTestContainer;
let options: NonNullable<S3Options>;
let storage: S3ObjectStorage;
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
  options = {
    endpoint,
    publicUrl: 'https://media.example',
    buckets: { private: { name: 'files', ...credentials }, public: { name: 'media', ...credentials } },
  };
  const client = new S3Client({ region: 'us-east-1', endpoint, forcePathStyle: true, credentials });
  for (const Bucket of ['files', 'media']) await client.send(new CreateBucketCommand({ Bucket }));
  storage = new S3ObjectStorage(options);
}, 60_000);
afterAll(() => container.stop());

const contentOf = async (key: string) => {
  const stored = await storage.read('private', key);
  return stored && buffer(stored.content);
};
const put = (url: string, headers: Record<string, string>, body: Buffer) =>
  fetch(url, { method: 'PUT', headers, body: new Uint8Array(body) });

it('takes from a browser exactly the file the address was signed for', async () => {
  const picture = png('front');
  const { url, headers } = await storage.signUpload(
    'incoming/1',
    { mimeType: 'image/png', sizeBytes: picture.length },
    60,
  );
  expect((await put(url, headers, png('longer than announced'))).status).toBe(403);
  expect((await put(url, { 'content-type': 'text/html' }, picture)).status).toBe(403);
  expect((await put(url.replace('incoming/1', 'files/1'), headers, picture)).status).toBe(403);
  expect((await put(url, headers, picture)).status).toBe(200);
  expect(await contentOf('incoming/1')).toEqual(picture);
});

it('copies only the content that was read', async () => {
  await storage.save('private', 'incoming/2', png('checked'), 'image/png');
  const read = await storage.read('private', 'incoming/2');
  const from = { key: 'incoming/2', etag: read!.etag };
  expect(await storage.copyIfUnchanged(from, 'files/2.png', 'image/png')).toBe(true);
  await storage.save('private', 'incoming/2', png('replaced'), 'image/png');
  expect(await storage.copyIfUnchanged(from, 'files/3.png', 'image/png')).toBe(false);
  expect(await contentOf('files/2.png')).toEqual(png('checked'));
  expect(await contentOf('files/3.png')).toBeNull();
});

it('reads a private file only with a signed address', async () => {
  await storage.save('private', 'incoming/4', png('secret'), 'image/png');
  const { etag } = (await storage.read('private', 'incoming/4'))!;
  await storage.copyIfUnchanged({ key: 'incoming/4', etag }, 'files/4.png', 'image/png');
  const url = await storage.signDownload('files/4.png', 60);
  const answer = await fetch(url);
  expect(answer.status).toBe(200);
  expect(answer.headers.get('cache-control')).toBe('private, no-store');
  expect((await fetch(url.split('?')[0]!)).status).toBe(403);
});

it('keeps public files apart and removes them', async () => {
  await storage.save('public', 'pictures/5.png', png(), 'image/png');
  expect(await storage.read('private', 'pictures/5.png')).toBeNull();
  expect(storage.publicUrl('pictures/5.png')).toBe('https://media.example/pictures/5.png');
  await storage.remove('public', 'pictures/5.png');
  expect(await storage.read('public', 'pictures/5.png')).toBeNull();
});

it('says so when no storage is set up', () => {
  expect(() => new S3ObjectStorage(null).publicUrl('x')).toThrow('not set up');
});
