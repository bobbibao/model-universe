import { z } from 'zod';

export const searchModelFamiliesSchema = z.object({
  /** A part of the name or the model code. */
  q: z.string().trim().max(120).default(''),
});
export type SearchModelFamiliesDto = z.output<typeof searchModelFamiliesSchema>;

export const modelFamiliesResponseSchema = z.array(
  z.object({
    id: z.int(),
    name: z.string(),
    brandName: z.string(),
    modelCode: z.string().nullable(),
    scale: z.string().nullable(),
    /** `null` while customers can see none of its products. */
    imageUrl: z.string().nullable(),
  }),
);
export type ModelFamilyDto = z.output<typeof modelFamiliesResponseSchema>[number];
