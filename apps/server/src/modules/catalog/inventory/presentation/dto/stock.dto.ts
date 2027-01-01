import { z } from 'zod';
import { idSchema, pageQueryFields, POSTGRES_INTEGER_MAX } from '#platform/http/request.schema.js';
import { STOCK_SOURCES } from '../../domain/stock-import.js';
import { ADJUSTMENT_REASONS, MAX_STOCK } from '../../domain/stock-adjustment.policy.js';

const MAX_LINES = 50;
/** As many as the product list lets an admin choose. */
const MAX_ADJUSTED = 500;
const MAX_QUANTITY = 100_000;
const MAX_NOTE_LENGTH = 500;
const MAX_TRANSFER_REASON_LENGTH = 2000;
const MIN_EXPLANATION_LENGTH = 5;

const productIdSchema = z.int().min(1).max(POSTGRES_INTEGER_MAX);
const noteSchema = z
  .string()
  .trim()
  .max(MAX_NOTE_LENGTH)
  .nullable()
  .default(null)
  .transform((note) => (note === '' ? null : note));
/** A list in which each product is once. */
const productLines = <TLine extends z.ZodType<{ productId: number }>>(line: TLine, maxLines = MAX_LINES) =>
  z
    .array(line)
    .min(1)
    .max(maxLines)
    .refine((lines) => new Set(lines.map(({ productId }) => productId)).size === lines.length, {
      error: 'Name each product once.',
    });

export const receiveStockSchema = z.object({
  supplierId: productIdSchema,
  note: noteSchema,
  items: productLines(
    z.object({
      productId: productIdSchema,
      quantity: z.int().min(1).max(MAX_QUANTITY),
      importPriceVnd: z.int().min(0).max(POSTGRES_INTEGER_MAX),
    }),
  ),
});
export type ReceiveStockDto = z.output<typeof receiveStockSchema>;

export const stockLotsResponseSchema = z.array(
  z.object({
    lotId: z.int(),
    quantity: z.int(),
    unitsLeft: z.int(),
    unitCostVnd: z.int().nullable(),
    receivedAt: z.iso.datetime(),
    reservedUnits: z.int(),
    orders: z.array(
      z.object({
        orderId: z.int(),
        quantity: z.int(),
        returned: z.int(),
        status: z.enum(['PROCESSING', 'SHIPPED', 'DELIVERED']),
        unitPriceVnd: z.int().nullable(),
      }),
    ),
  }),
);

export const listStockImportsSchema = z.object({
  ...pageQueryFields,
  supplierId: idSchema.optional(),
  productId: idSchema.optional(),
});
export type ListStockImportsDto = z.output<typeof listStockImportsSchema>;

export const stockImportResponseSchema = z.object({
  id: z.int(),
  /** `null` for goods that are not from a supplier: `source` says where they are from. */
  supplier: z.object({ id: z.int(), name: z.string(), contactPhone: z.string().nullable() }).nullable(),
  source: z.enum(STOCK_SOURCES).nullable(),
  createdByUserId: z.int(),
  createdByName: z.string().nullable(),
  note: z.string().nullable(),
  totalCostVnd: z.int(),
  createdAt: z.iso.datetime(),
  items: z.array(
    z.object({
      productId: z.int(),
      quantity: z.int(),
      importPriceVnd: z.int(),
      location: z.string().nullable(),
      name: z.string(),
      sku: z.string(),
      imageUrl: z.string(),
    }),
  ),
});

export const stockImportPageResponseSchema = z.object({
  items: z.array(stockImportResponseSchema),
  page: z.int(),
  perPage: z.int(),
  total: z.int(),
});

export const adjustStockSchema = z
  .object({
    correction: z.discriminatedUnion('mode', [
      z.object({ mode: z.literal('set'), value: z.int().min(0).max(MAX_STOCK) }),
      z.object({
        mode: z.literal('add'),
        value: z
          .int()
          .min(-MAX_STOCK)
          .max(MAX_STOCK)
          .refine((value) => value !== 0, { error: 'Choose a change other than 0.' }),
      }),
    ]),
    reason: z.enum(ADJUSTMENT_REASONS),
    note: noteSchema,
    /** With the stock the admin saw: when it changed since, nothing is corrected. */
    items: productLines(z.object({ productId: productIdSchema, expectedStock: z.int().min(0) }), MAX_ADJUSTED),
  })
  .refine(({ reason, note }) => reason !== 'other' || (note?.length ?? 0) >= MIN_EXPLANATION_LENGTH, {
    path: ['note'],
    error: `Describe the reason in at least ${MIN_EXPLANATION_LENGTH} characters.`,
  });
export type AdjustStockDto = z.output<typeof adjustStockSchema>;

export const transferStockSchema = z
  .object({
    fromProductId: productIdSchema,
    /** The product of the same model in the condition the units are really in. */
    toProductId: productIdSchema,
    quantity: z.int().min(1).max(MAX_QUANTITY),
    reason: z.string().trim().min(1).max(MAX_TRANSFER_REASON_LENGTH),
  })
  .refine(({ fromProductId, toProductId }) => fromProductId !== toProductId, {
    path: ['toProductId'],
    error: 'Choose another product.',
  });
export type TransferStockDto = z.output<typeof transferStockSchema>;

export const stockAdjustmentResultResponseSchema = z.object({
  adjusted: z.array(z.object({ productId: z.int(), stockBefore: z.int(), stock: z.int() })),
  skippedCount: z.int(),
});

export const stockAdjustmentsResponseSchema = z.array(
  z.object({
    id: z.int(),
    stockBefore: z.int(),
    stockAfter: z.int(),
    reason: z.enum(ADJUSTMENT_REASONS),
    note: z.string().nullable(),
    adjustedByUserId: z.int(),
    adjustedByName: z.string().nullable(),
    createdAt: z.iso.datetime(),
  }),
);
