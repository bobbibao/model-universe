import { z } from 'zod';
import { personal } from '#platform/http/personal.js';
import { daySchema } from '#platform/http/request.schema.js';
import { PRINT_STATES } from '../../application/shipments/shipment.repository.interface.js';
import { LABEL_SIZES, MAX_LABELS } from '../../domain/print-batch.js';

export const printQueueSchema = z.object({
  state: z.enum(PRINT_STATES).default('unprinted'),
  day: daySchema.nullable().default(null).describe('The day in Vietnam when the waybills were made.'),
});
export type PrintQueueDto = z.output<typeof printQueueSchema>;

export const printLabelsSchema = z.object({
  shipmentIds: z.array(z.int().positive()).min(1).max(MAX_LABELS),
  size: z.enum(LABEL_SIZES).default('A6'),
});
export type PrintLabelsDto = z.output<typeof printLabelsSchema>;

const count = z.int();
const isoTime = z.iso.datetime();

export const printQueueResponseSchema = z.object({
  labels: z.array(
    z.object({
      shipmentId: z.int(),
      orderId: z.int(),
      orderCode: z.string(),
      mode: z.enum(['live', 'simulate']),
      carrierName: z.string(),
      carrierCode: z.string(),
      trackingNumber: z.string().nullable(),
      parcelIndex: count,
      parcelCount: count,
      cartonCode: z.string().nullable(),
      weightGram: count,
      recipientName: personal(z.string()),
      phone: personal(z.string()),
      address: personal(z.string()),
      codAmountVnd: count,
      note: personal(z.string().nullable()),
      items: z.array(z.object({ name: z.string(), quantity: count })),
      printedAt: isoTime.nullable(),
      printCount: count,
      createdAt: isoTime,
    }),
  ),
  ordersWithoutWaybill: z.array(
    z.object({
      orderId: z.int(),
      orderCode: z.string(),
      isPlanned: z.boolean(),
      isOnItsWay: z.boolean(),
      missingParcels: count,
      recipientName: personal(z.string()),
      address: personal(z.string()),
    }),
  ),
  counts: z.object({ unprinted: count, printed: count }),
});

const batchFields = {
  id: z.int(),
  size: z.enum(LABEL_SIZES),
  labelCount: count,
  reprintCount: count,
  createdAt: isoTime,
};
export const printedBatchResponseSchema = z.object(batchFields);
export const printBatchesResponseSchema = z.array(
  z.object({ ...batchFields, createdBy: z.string().nullable().describe('The name of who printed it.') }),
);

export const carrierLabelsResponseSchema = z.object({
  url: z.string().nullable().describe('Where the carriers print them; `null` without a real waybill.'),
  count,
});
