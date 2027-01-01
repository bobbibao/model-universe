import { z } from 'zod';

/** `2`: the areas of since July 2025, province and ward. */
const level = z.enum(['2', '3']).default('3');
const areaCode = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9]{1,40}$/, 'Use the code of the area.');

export const listProvincesSchema = z.object({ level });
export type ListProvincesDto = z.output<typeof listProvincesSchema>;

export const listDistrictsSchema = z.object({ province: areaCode });
export type ListDistrictsDto = z.output<typeof listDistrictsSchema>;

export const listCommunesSchema = z
  .object({ district: areaCode.optional(), province: areaCode.optional() })
  .refine(({ district, province }) => (district === undefined) !== (province === undefined), {
    path: ['district'],
    error: 'Name the district, or the province for the areas with two levels.',
  });
export type ListCommunesDto = z.output<typeof listCommunesSchema>;

export const areasResponseSchema = z.array(z.object({ code: z.string(), name: z.string() }));

export const searchAddressSchema = z.object({
  q: z.string().trim().min(3).max(200),
  province: z.string().trim().max(100).default(''),
  level,
});
export type SearchAddressDto = z.output<typeof searchAddressSchema>;

export const findPlaceSchema = z.object({ id: z.string().regex(/^[A-Za-z0-9_.:=-]{6,300}$/), level });
export type FindPlaceDto = z.output<typeof findPlaceSchema>;

export const locateSchema = z.object({
  lat: z.coerce.number().min(8).max(24),
  lng: z.coerce.number().min(102).max(110),
  level,
});
export type LocateDto = z.output<typeof locateSchema>;

const suggestionSchema = z.object({
  label: z.string(),
  street: z.string(),
  province: z.string().nullable(),
  district: z.string().nullable(),
  ward: z.string().nullable(),
  latitude: z.number().nullable(),
  longitude: z.number().nullable(),
  placeId: z.string().nullable(),
});
export const suggestionsResponseSchema = z.array(suggestionSchema);
/** Without a place when the map knows none there. */
export const placeResponseSchema = z.object({ place: suggestionSchema.nullable() });

export const deliveryConfigResponseSchema = z.object({
  /** `false`: the customer types the area names. */
  hasAreas: z.boolean(),
  codLimitVnd: z.int(),
  mapStyleUrl: z.string().nullable(),
});
