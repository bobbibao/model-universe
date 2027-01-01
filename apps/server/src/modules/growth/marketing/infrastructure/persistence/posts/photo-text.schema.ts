import { z } from 'zod';
import {
  type IPhotoText,
  MAX_LINES,
  MAX_TEXT_LENGTH,
  PHOTO_TEXT_SIZES,
  tidyPlacements,
} from '../../../domain/posts/photo-text.js';

const placement = z
  .object({
    src: z.string().min(1),
    x: z.number(),
    y: z.number(),
    scale: z.number().catch(1),
    angle: z.number().catch(0),
  })
  .nullable()
  .catch(null);

/** The text as the first shop stores it. */
const storedPhotoTextSchema = z
  .object({
    enabled: z.boolean(),
    text: z
      .string()
      .max(MAX_TEXT_LENGTH)
      .refine((text) => text.split('\n').length <= MAX_LINES),
    size: z.enum(PHOTO_TEXT_SIZES).catch('m'),
    positions: z.array(placement).catch([]),
  })
  .transform(({ enabled, text, size, positions }): IPhotoText => ({
    isEnabled: enabled,
    text,
    size,
    placements: tidyPlacements(positions.flatMap((stored) => (stored ? [{ ...stored, photoUrl: stored.src }] : []))),
  }));

/** `null` when nothing usable is stored. */
export const readPhotoText = (stored: unknown): IPhotoText | null =>
  storedPhotoTextSchema.safeParse(stored).data ?? null;

export const writePhotoText = ({ isEnabled, text, size, placements }: IPhotoText): object => ({
  enabled: isEnabled,
  text,
  size,
  positions: placements.map(({ photoUrl, x, y, scale, angle }) => ({ src: photoUrl, x, y, scale, angle })),
});
