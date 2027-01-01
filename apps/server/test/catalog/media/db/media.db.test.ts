import { createHash, randomUUID } from 'node:crypto';
import { Sequelize } from 'sequelize-typescript';
import sharp from 'sharp';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { OBJECT_STORAGE } from '#common/application/object-storage.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { type IFileReader, type IFileSubject, type IPrivateFile, MediaFacade } from '#modules/catalog/media/index.js';
import { InMemoryObjectStorage } from '#test/fakes/in-memory-object.storage.js';
import { png } from '#test/fakes/pictures.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { startApi } from '#test/support/test-apps.js';

const customer = signedInAs({ userId: 1, role: 'USER' });
const stranger = signedInAs({ userId: 2, role: 'USER' });
const staff = signedInAs({ userId: 8, role: 'STAFF' });
const admin = signedInAs({ userId: 9, role: 'ADMIN' });

const storage = new InMemoryObjectStorage();
let app: Awaited<ReturnType<typeof startApi>>;
let sequelize: Sequelize;
let media: MediaFacade;
beforeAll(async () => {
  app = await startApi({ override: (builder) => builder.overrideProvider(OBJECT_STORAGE).useValue(storage) });
  sequelize = app.get(Sequelize);
  media = app.get(MediaFacade);
  await sequelize.query(
    `INSERT INTO identity."user" (id, email, password_hash, first_name, last_name, created_at, updated_at)
     SELECT id, id || '@test.example', '-', 'Test', 'Person', now(), now() FROM unnest(ARRAY[1, 2, 8, 9]) AS id`,
  );
});
afterAll(() => app.close());

const http = () => request(app.getHttpServer());
type Person = Record<string, string>;
const start = (person: Person, purpose: string, file: object = { mimeType: 'image/png', sizeBytes: 100 }) =>
  http()
    .post('/api/v1/uploads')
    .set(person)
    .send({ purpose, ...file });
const complete = (person: Person, uploadId: string, purpose: string) =>
  http().post(`/api/v1/uploads/${uploadId}/complete`).set(person).send({ purpose, originalName: 'front.png' });
/** What the browser does: start, send, complete. */
const upload = async (person: Person, purpose: string, content: Buffer = png(randomUUID())) => {
  const { body } = (await start(person, purpose).expect(201)) as { body: { uploadId: string; url: string } };
  storage.upload(body.url, content);
  return { uploadId: body.uploadId, url: body.url, answer: await complete(person, body.uploadId, purpose) };
};
const uploadedId = async (person: Person, purpose: string) =>
  ((await upload(person, purpose)).answer.body as IPrivateFile).id;
const attach = (ids: number[], subject: IFileSubject, uploaderUserId = 1) =>
  app.get<IUnitOfWork>(UNIT_OF_WORK).run((transaction) => media.attach(ids, subject, uploaderUserId, transaction));
const read = (person: Person, id: number) => http().get(`/api/v1/files/${id}`).set(person);

describe('uploading a private file', () => {
  it('keeps what the browser sent, with its fingerprint', async () => {
    const content = png('front');
    const { answer, uploadId } = await upload(customer, 'buyback', content);
    expect(answer.status).toBe(201);
    expect(answer.body).toEqual({
      id: expect.any(Number) as number,
      purpose: 'buyback',
      recordId: null,
      uploadedByUserId: 1,
      originalName: 'front.png',
      mimeType: 'image/png',
      sizeBytes: content.length,
      sha256: createHash('sha256').update(content).digest('hex'),
      createdAt: expect.any(String) as string,
    });
    const again = await Promise.all([1, 2, 3].map(() => complete(customer, uploadId, 'buyback')));
    for (const { body } of again) expect(body).toEqual(answer.body);
  });

  it('records one file when the same upload is completed several times at once', async () => {
    const { body } = (await start(customer, 'return').expect(201)) as { body: { uploadId: string; url: string } };
    storage.upload(body.url, png('at once'));
    const answers = await Promise.all(Array.from({ length: 6 }, () => complete(customer, body.uploadId, 'return')));
    expect(answers.map(({ status }) => status)).toEqual(Array<number>(6).fill(201));
    expect(new Set(answers.map((answer) => (answer.body as IPrivateFile).id)).size).toBe(1);
  });

  it('believes the content, not the sender', async () => {
    const { answer } = await upload(customer, 'pawn', Buffer.from('<html><script>alert(1)</script></html>'));
    expect(answer.status).toBe(400);
    expect(answer.body).toMatchObject({ reason: 'FILE_TYPE' });
    const tooBig = await upload(customer, 'pawn', Buffer.concat([png(), Buffer.alloc(10 * 1024 * 1024)]));
    expect(tooBig.answer.body).toMatchObject({ reason: 'FILE_SIZE' });
    const empty = await upload(customer, 'pawn', Buffer.alloc(0));
    expect(empty.answer.status).toBe(400);
  });

  it('refuses a file that was replaced while it was checked', async () => {
    const { body } = (await start(customer, 'pawn').expect(201)) as { body: { uploadId: string; url: string } };
    storage.upload(body.url, png('checked'));
    storage.onRead = () => {
      storage.upload(body.url, Buffer.from('something else'));
    };
    const answer = await complete(customer, body.uploadId, 'pawn');
    storage.onRead = undefined;
    expect(answer.status).toBe(409);
    expect(answer.body).toMatchObject({ reason: 'FILE_CHANGED' });
  });

  it('lets nobody else finish it, nor for another purpose', async () => {
    const { body } = (await start(customer, 'pawn').expect(201)) as { body: { uploadId: string; url: string } };
    storage.upload(body.url, png('mine'));
    expect((await complete(stranger, body.uploadId, 'pawn')).status).toBe(404);
    expect((await complete(customer, body.uploadId, 'buyback')).status).toBe(404);
    await complete(customer, body.uploadId, 'pawn').expect(201);
    expect((await complete(stranger, body.uploadId, 'pawn')).status).toBe(404);
  });

  it('refuses wrong requests before anything is sent', async () => {
    expect((await start(customer, 'holiday')).status).toBe(400);
    expect((await start(customer, 'pawn', { mimeType: 'video/mp4', sizeBytes: 1 })).body).toMatchObject({
      reason: 'FILE_TYPE',
    });
    expect((await start(customer, 'pawn', { mimeType: 'image/png', sizeBytes: 11_000_000 })).status).toBe(400);
    for (const person of [customer, staff]) expect((await start(person, 'refund_transfer')).status).toBe(403);
    expect((await complete(customer, randomUUID(), 'refund_transfer')).status).toBe(403);
  });
});

describe('attaching files to a record', () => {
  it('gives them to one record for good', async () => {
    const ids = [await uploadedId(customer, 'buyback'), await uploadedId(customer, 'buyback')];
    const subject: IFileSubject = { purpose: 'buyback', recordId: 70 };
    expect(await attach(ids, subject)).toMatchObject(ids.map((id) => ({ id, recordId: 70 })));
    expect(await attach(ids, subject)).toHaveLength(2);
    await expect(attach(ids, { purpose: 'buyback', recordId: 71 })).rejects.toMatchObject({ code: 'not_found' });
    expect((await media.listOf(subject)).map(({ id }) => id)).toEqual(ids);
    expect(await media.listOf(subject, { uploaderUserId: 2 })).toEqual([]);
    expect((await media.listByIds(ids)).map(({ id }) => id)).toEqual(ids);
    await expect(
      sequelize.query('UPDATE media.media_object SET record_id = 71 WHERE id = :id', { replacements: { id: ids[0] } }),
    ).rejects.toThrow('stays with its record');
  });

  it('attaches all or none, and only what the person uploaded for this', async () => {
    const [mine, foreign] = [await uploadedId(customer, 'pawn'), await uploadedId(stranger, 'pawn')];
    const other = await uploadedId(customer, 'return');
    for (const id of [foreign, other, 999_999])
      await expect(attach([mine, id], { purpose: 'pawn', recordId: 80 })).rejects.toMatchObject({ code: 'not_found' });
    expect(await media.listOf({ purpose: 'pawn', recordId: 80 })).toEqual([]);
  });

  it('gives a file to one of two records that want it at once', async () => {
    const id = await uploadedId(customer, 'pawn');
    const wanted = await Promise.allSettled(
      [90, 91, 92, 93].map((recordId) => attach([id], { purpose: 'pawn', recordId })),
    );
    expect(wanted.filter(({ status }) => status === 'fulfilled')).toHaveLength(1);
  });
});

describe('reading a private file', () => {
  it('is for the person who uploaded it and an admin', async () => {
    const id = await uploadedId(customer, 'pawn');
    for (const person of [customer, admin]) {
      const answer = await read(person, id);
      expect(answer.status).toBe(302);
      expect(answer.headers.location).toMatch(/^https:\/\/storage\.example\/files\/[\w-]+\.png\?signature=/);
      expect(answer.headers['cache-control']).toBe('private, no-store');
    }
    for (const person of [stranger, staff]) expect((await read(person, id)).status).toBe(404);
    expect((await read(admin, 999_999)).status).toBe(404);
  });

  it('is for a customer when the module that owns the record allows it', async () => {
    const id = await uploadedId(admin, 'return');
    const transfer = await uploadedId(admin, 'refund_transfer');
    const reader: IFileReader = {
      purpose: 'return',
      canRead: (recordId, userId) => Promise.resolve(recordId === 100 && userId === 1),
    };
    media.letRead(reader);
    expect((await read(customer, id)).status).toBe(404);
    await attach([id], { purpose: 'return', recordId: 100 }, 9);
    await attach([transfer], { purpose: 'refund_transfer', recordId: 100 }, 9);
    expect((await read(customer, id)).status).toBe(302);
    expect((await read(stranger, id)).status).toBe(404);
    expect((await read(customer, transfer)).status).toBe(404);
    expect(() => {
      media.letRead(reader);
    }).toThrow('already registered');
  });

  it('needs a signed-in person, like uploading', async () => {
    expect((await read({}, 1)).status).toBe(401);
    expect((await start({}, 'pawn')).status).toBe(401);
    expect((await complete({}, randomUUID(), 'pawn')).status).toBe(401);
  });
});

describe('public pictures', () => {
  it('are stored under an address of their own and removed by it', async () => {
    const url = await media.savePublicPicture(png());
    expect(url).toMatch(/^https:\/\/media\.example\/pictures\/[\w-]+\.png$/);
    const key = new URL(url).pathname.slice(1);
    expect(storage.has('public', key)).toBe(true);
    await media.removePublicPicture('https://elsewhere.example/pictures/1.png');
    await media.removePublicPicture(url);
    expect(storage.has('public', key)).toBe(false);
    await expect(media.savePublicPicture(Buffer.from('<svg/>'))).rejects.toMatchObject({ reason: 'FILE_TYPE' });
  });

  it('do not tell where they were taken, also not those of a review', async () => {
    const photo = await sharp({ create: { width: 8, height: 8, channels: 3, background: '#c33' } })
      .withExif({ IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '10/1 50/1 30/1' } })
      .jpeg()
      .toBuffer();
    const { answer } = await upload(customer, 'review', photo);
    const [file] = await attach([(answer.body as IPrivateFile).id], { purpose: 'review', recordId: 71 });
    await media.publish({ purpose: 'review', recordId: 71 });
    for (const url of [media.publicAddressOf(file!).url, await media.savePublicPicture(photo)]) {
      const shown = storage.objects.get(`public/${new URL(url).pathname.slice(1)}`);
      expect((await sharp(shown).metadata()).exif).toBeUndefined();
    }
  });
});
