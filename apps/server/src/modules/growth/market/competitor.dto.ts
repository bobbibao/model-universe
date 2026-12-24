import { z } from 'zod';

export const webAddressSchema = z.url({ protocol: /^https?$/ }).max(255);

export const saveCompetitorSchema = z.object({
  name: z.string().trim().min(2).max(100),
  website: webAddressSchema.nullable().default(null),
  notes: z.string().trim().max(2_000).nullable().default(null),
  isActive: z.boolean().default(true),
});
export type SaveCompetitorDto = z.output<typeof saveCompetitorSchema>;

export const competitorResponseSchema = z.object({
  id: z.int(),
  name: z.string(),
  website: z.string().nullable(),
  notes: z.string().nullable(),
  isActive: z.boolean(),
});
export type CompetitorDto = z.output<typeof competitorResponseSchema>;
export const competitorsResponseSchema = z.array(competitorResponseSchema);

/** The competitor a price or campaign belongs to. */
export const competitorNameSchema = competitorResponseSchema.pick({ id: true, name: true });

export const removedResponseSchema = z.object({ removed: z.literal(true) });
export type RemovedDto = z.output<typeof removedResponseSchema>;
