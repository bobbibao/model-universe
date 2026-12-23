import type { INestApplication } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import {
  type ITransferPhotoStore,
  TRANSFER_PHOTO_STORE,
} from '#modules/sales/refunds/application/ports/transfer-photo.store.interface.js';
import { startApi } from '#test/support/test-apps.js';

const OWNER = 9;
const OTHER = 8;
let app: INestApplication;
let sequelize: Sequelize;
beforeAll(async () => {
  app = await startApi();
  sequelize = app.get(Sequelize);
  await sequelize.query(`INSERT INTO identity."user"
      (id, email, password_hash, first_name, last_name, created_at, updated_at)
    SELECT id, id || '@test.example', '-', 'Test', 'User', now(), now() FROM unnest(ARRAY[8, 9]) id`);
});
afterAll(() => app.close());

let sequence = 0;
const upload = async (uploader = OWNER, purpose = 'refund_transfer') => {
  const [file] = await sequelize.query<{ id: number }>(
    `INSERT INTO media.media_object
       (upload_id, key, purpose, original_name, mime_type, size_bytes, sha256, uploaded_by_user_id)
     VALUES (gen_random_uuid(), :key, :purpose, 'a.jpg', 'image/jpeg', 1, :key, :uploader) RETURNING id`,
    { replacements: { key: `sha-${sequence++}`, purpose, uploader }, type: QueryTypes.SELECT },
  );
  return file!.id;
};
const attach = (photoIds: readonly number[], refundId: number) =>
  app
    .get<IUnitOfWork>(UNIT_OF_WORK)
    .run((transaction) =>
      app.get<ITransferPhotoStore>(TRANSFER_PHOTO_STORE).attach(photoIds, OWNER, refundId, transaction),
    );

it('gives the photos of a transfer to one refund for good', async () => {
  const photo = await upload();
  const attached = [{ id: photo, sha256: expect.stringMatching(/^sha-/) as string }];
  expect(await attach([photo], 1)).toEqual(attached);
  expect(await attach([photo], 1)).toEqual(attached);
  await expect(attach([photo], 2)).rejects.toThrow('belongs to another record');
});

it('refuses the photo of somebody else or for something else, and then keeps none', async () => {
  const mine = await upload();
  for (const wrong of [await upload(OTHER), await upload(OWNER, 'return'), 999_999])
    await expect(attach([mine, wrong], 3)).rejects.toThrow('not found');
  expect(await attach([mine], 4)).toHaveLength(1);
});
