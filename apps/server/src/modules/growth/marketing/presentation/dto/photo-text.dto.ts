import { z } from 'zod';
import {
  MAX_LINES,
  MAX_PLACEMENTS,
  MAX_SCALE,
  MAX_TEXT_LENGTH,
  MIN_SCALE,
  PHOTO_TEXT_SIZES,
} from '../../domain/posts/photo-text.js';

const photoUrl = z.string().min(1).max(500);
const size = z.enum(PHOTO_TEXT_SIZES);
/** `{gia}` stands for the price of the product at the time of the post. */
const text = z
  .string()
  .transform((written) => written.replace(/\r\n?/g, '\n'))
  .pipe(
    z
      .string()
      .max(MAX_TEXT_LENGTH)
      .refine((written) => written.split('\n').length <= MAX_LINES, `Write at most ${MAX_LINES} lines.`),
  );
/** A share of the width or the height of the photo. */
const share = z.number().min(0).max(1);

export const savePhotoTextSchema = z.strictObject({
  isEnabled: z.boolean(),
  text,
  size,
  placements: z
    .array(
      z.strictObject({
        photoUrl,
        x: share,
        y: share,
        scale: z.number().min(MIN_SCALE).max(MAX_SCALE).default(1),
        angle: z.number().min(-180).max(180).default(0),
      }),
    )
    .max(MAX_PLACEMENTS),
});
export type SavePhotoTextDto = z.output<typeof savePhotoTextSchema>;

export const findPhotoPlaceSchema = z.strictObject({ photoUrl, text, size });
export type FindPhotoPlaceDto = z.output<typeof findPhotoPlaceSchema>;

export const postedPhotoSchema = z.object({ photoUrl });
export type PostedPhotoDto = z.output<typeof postedPhotoSchema>;

export const placeResponseSchema = z.object({ x: z.number(), y: z.number() });
export const photoTextResponseSchema = z.object({
  isEnabled: z.boolean(),
  text: z.string(),
  size,
  placements: z.array(placeResponseSchema.extend({ photoUrl: z.string(), scale: z.number(), angle: z.number() })),
  priceText: z.string(),
  photos: z.array(z.string()),
});
