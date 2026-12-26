import { z } from 'zod';

const text = z
  .string()
  .nullish()
  .transform((value) => value ?? undefined);

export const photonSchema = z.object({
  features: z
    .array(
      z.object({
        properties: z.object({
          name: text,
          housenumber: text,
          street: text,
          locality: text,
          district: text,
          city: text,
          county: text,
          state: text,
        }),
        geometry: z.object({ coordinates: z.tuple([z.number(), z.number()]) }),
      }),
    )
    .default([]),
});
export type PhotonFeature = z.output<typeof photonSchema>['features'][number];

export const openmapPredictionsSchema = z.object({
  predictions: z
    .array(
      z.object({
        description: z.string(),
        place_id: z.string(),
        structured_formatting: z.object({ main_text: text }).optional(),
      }),
    )
    .default([]),
});

const openmapResult = z.object({
  formatted_address: text,
  name: text,
  geometry: z.object({ location: z.object({ lat: z.number(), lng: z.number() }) }),
  address_components: z.array(z.object({ long_name: z.string() })).default([]),
});
export type OpenmapResult = z.output<typeof openmapResult>;

export const openmapPlaceSchema = z.object({
  result: openmapResult.nullish().transform((result) => result ?? null),
});
export const openmapPlacesSchema = z.object({ results: z.array(openmapResult).default([]) });
