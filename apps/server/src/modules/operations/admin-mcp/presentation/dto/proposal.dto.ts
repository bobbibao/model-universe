import { z } from 'zod';
import { pageQueryFields } from '#platform/http/request.schema.js';
import { ADJUSTMENT_REASONS } from '../../../../catalog/inventory/index.js';
import { PROPOSAL_STATES } from '../../domain/proposal.entity.js';

export const listProposalsSchema = z.object({ ...pageQueryFields, state: z.enum(PROPOSAL_STATES).optional() });
export type ListProposalsDto = z.output<typeof listProposalsSchema>;

const prices = z.object({
  /** S; an older product has none. */
  sellingPriceVnd: z.int().nullable(),
  listPriceVnd: z.int(),
  buybackPriceVnd: z.int().nullable(),
});
const stock = z.object({ stock: z.int() });
const time = z.iso.datetime();

export const proposalPageResponseSchema = z.object({
  page: z.int(),
  perPage: z.int(),
  total: z.int(),
  items: z.array(
    z.object({
      id: z.int(),
      changeId: z.int(),
      productId: z.int(),
      productName: z.string(),
      sku: z.string(),
      change: z.discriminatedUnion('kind', [
        z.object({ kind: z.literal('price'), before: prices, after: prices }),
        z.object({ kind: z.literal('stock'), before: stock, after: stock, stockReason: z.enum(ADJUSTMENT_REASONS) }),
      ]),
      /** In the words of the application. */
      why: z.string(),
      state: z.enum(PROPOSAL_STATES),
      application: z.string(),
      proposedFor: z.string(),
      decidedBy: z.string().nullable(),
      createdAt: time,
      decidedAt: time.nullable(),
      isOutdated: z.boolean(),
    }),
  ),
});
