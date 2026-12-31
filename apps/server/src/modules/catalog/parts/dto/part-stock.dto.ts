import { z } from 'zod';
import { idSchema, pageQueryFields, periodQueryFields } from '#platform/http/request.schema.js';
import { ADJUSTMENT_REASONS, MAX_STOCK, STOCK_SOURCES } from '../../inventory/index.js';
import { bodyIdSchema, MAX_NAME, optionalText, pageFields, priceSchema, searchSchema } from './fields.js';

const MAX_NOTE = 500;
const MIN_EXPLANATION = 5;
const quantity = z.int().min(1).max(MAX_STOCK);
/** The stock this person saw: when it changed since, nothing moves. */
const expectedStock = z.int().min(0).max(MAX_STOCK);
const isExplained = ({ reason, note }: { readonly reason: string; readonly note: string | null }): boolean =>
  reason !== 'other' || (note?.length ?? 0) >= MIN_EXPLANATION;
const UNEXPLAINED = { path: ['note'], error: `Describe the reason in at least ${MIN_EXPLANATION} characters.` };

export const receivePartSchema = z.strictObject({
  quantity,
  /** For one unit; `null` when nobody knows it. */
  unitCostVnd: priceSchema.nullable(),
  source: z.enum(STOCK_SOURCES),
  supplierId: bodyIdSchema.nullable().default(null),
  /** The shelf or box; the part is there from now on. */
  location: optionalText(MAX_NAME),
  note: optionalText(MAX_NOTE),
});
export type ReceivePartDto = z.output<typeof receivePartSchema>;

/** Units that leave the shop without an order. */
export const issuePartSchema = z
  .strictObject({
    quantity,
    expectedStock,
    reason: z.enum(['damaged', 'lost', 'display_or_gift', 'other']),
    note: optionalText(MAX_NOTE),
  })
  .refine(isExplained, UNEXPLAINED);
export type IssuePartDto = z.output<typeof issuePartSchema>;

export const countPartSchema = z
  .strictObject({
    /** What was counted, without the units of orders and open checkouts. */
    stock: expectedStock,
    expectedStock,
    reason: z.enum(['count', 'found', 'lost', 'entry_error', 'other']),
    note: optionalText(MAX_NOTE),
  })
  .refine(isExplained, UNEXPLAINED);
export type CountPartDto = z.output<typeof countPartSchema>;

export const partStockResponseSchema = z.object({ partId: z.int(), stock: z.int() });
export type PartStockDto = z.output<typeof partStockResponseSchema>;

export const listMovementsSchema = z.object({
  ...pageQueryFields,
  ...periodQueryFields,
  partId: idSchema.optional(),
  /** Finds parts as the list of parts does. */
  q: searchSchema.optional(),
  direction: z.enum(['in', 'out']).optional(),
});
export type ListMovementsDto = z.output<typeof listMovementsSchema>;

/** The records that move the stock of a part. */
const CAUSES = ['checkout_session', 'order', 'reservation', 'return_item', 'stock_adjustment', 'stock_import'] as const;
export const movementPageResponseSchema = z.object({
  ...pageFields,
  items: z.array(
    z.object({
      id: z.int(),
      part: z.object({ id: z.int(), sku: z.string(), name: z.string(), imageUrl: z.string() }),
      quantityChange: z.int(),
      stockBefore: z.int(),
      stockAfter: z.int(),
      cause: z.enum([...CAUSES, 'other']),
      causeId: z.int(),
      reason: z.enum(ADJUSTMENT_REASONS).nullable(),
      source: z.enum(STOCK_SOURCES).nullable(),
      location: z.string().nullable(),
      note: z.string().nullable(),
      /** `null` when nobody knows it or this person may not see it. */
      unitCostVnd: z.int().nullable(),
      /** `null` when an order, a hold or a return moved the units. */
      actorName: z.string().nullable(),
      createdAt: z.iso.datetime(),
    }),
  ),
});
export type MovementPageDto = z.output<typeof movementPageResponseSchema>;

export const movementCauseOf = (cause: string): MovementPageDto['items'][number]['cause'] =>
  CAUSES.find((known) => known === cause) ?? 'other';
