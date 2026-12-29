import jsqr from 'jsqr';
import sharp from 'sharp';
import { expect, it } from 'vitest';
import { paymentPictureOf } from '#modules/operations/api-bridge/tools/payment-picture.js';

const CODE = '00020101021238570010A000000727012700069704220113VQRQ0001ABCDE0208QRIBFTTA530370454061000005802VN';

/** What the camera of a phone reads. */
const read = async (picture: string | null) => {
  const image = sharp(Buffer.from(picture ?? '', 'base64')).ensureAlpha();
  const { data, info } = await image.raw().toBuffer({ resolveWithObject: true });
  return jsqr.default(new Uint8ClampedArray(data), info.width, info.height)?.data;
};

it('draws the code of a payment so that a phone reads it', async () => {
  expect(await read(await paymentPictureOf({ qrCode: CODE, amountVnd: 100_000 }))).toBe(CODE);
  expect(await read(await paymentPictureOf({ id: 3, payment: { qrCode: CODE } }))).toBe(CODE);
});

it('draws nothing where nothing is to pay', async () => {
  for (const answer of [null, 'text', [], { payment: null }, { link: { checkoutUrl: 'https://pay.payos.vn/web/1' } }])
    expect(await paymentPictureOf(answer)).toBeNull();
});
