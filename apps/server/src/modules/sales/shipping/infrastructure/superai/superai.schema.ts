import { z } from 'zod';

const code = z.union([z.string(), z.number()]).transform((value) => String(value).trim());
const text = z
  .string()
  .nullish()
  .transform((value) => value?.trim() ?? '');
const nullableText = text.transform((value) => (value === '' ? null : value));
/** Fees come as numbers or as text, now and then with a fraction of a VND. */
const vnd = z.coerce.number().catch(0).transform(Math.round);

/** Refused requests come with HTTP 200 and `error: true`. */
/** An answer without a plain yes or no in `error` says nothing. */
export const envelopeSchema = z.object({
  error: z.boolean(),
  message: z.string().catch(''),
  data: z.unknown(),
});

const listOf = <T extends z.ZodType>(row: T) =>
  z
    .array(row)
    .nullish()
    .transform((rows) => rows ?? []);

export const areasSchema = listOf(z.object({ code, name: code }));
export const twoLevelCommunesSchema = listOf(
  z
    .object({ commune_code: code, commune_name: code })
    .transform((row) => ({ code: row.commune_code, name: row.commune_name })),
);

export const quotesSchema = z
  .object({
    services: listOf(
      z
        .object({
          carrier_id: z.coerce.number().int(),
          carrier_name: code,
          shipment_fee: vnd,
          insurance_fee: vnd,
          estimated_pickup: nullableText,
          estimated_delivery: nullableText,
        })
        .transform((row) => ({
          carrierId: row.carrier_id,
          carrierName: row.carrier_name,
          shipmentFeeVnd: row.shipment_fee,
          insuranceFeeVnd: row.insurance_fee,
          feeVnd: row.shipment_fee + row.insurance_fee,
          estimatedPickup: row.estimated_pickup,
          estimatedDelivery: row.estimated_delivery,
        })),
    ),
  })
  .nullish()
  .transform((data) => data?.services ?? []);

export const warehousesSchema = z
  .object({
    warehouses: listOf(
      z
        .object({
          code,
          name: text,
          phone: nullableText,
          address: text,
          formatted_address: text,
          commune_name: text,
          district_name: text,
          province_name: text,
          status: code.nullish(),
        })
        .transform((row) => ({
          code: row.code,
          name: row.name || row.code,
          phone: row.phone,
          address: row.formatted_address || row.address,
          communeName: row.commune_name,
          districtName: row.district_name,
          provinceName: row.province_name,
          isActive: row.status === '1',
        })),
    ),
  })
  .nullish()
  .transform((data) => data?.warehouses ?? []);

const carrierId = z.coerce
  .number()
  .int()
  .catch(0)
  .transform((id) => (id > 0 ? id : null));

export const bookedSchema = z.object({
  superai_code: code,
  carrier_id: carrierId,
  carrier_name: nullableText,
  carrier_code: nullableText,
  fee: vnd,
  insurance: vnd,
  status: code.default('2'),
});

export const labelTokenSchema = z.object({ token: z.string().min(1) });

export const trackedSchema = z.object({
  order: z.object({
    carrier_id: carrierId,
    carrier_code: nullableText,
    status: code,
    updated_at: nullableText,
  }),
});

/** What SuperAI sends to the webhook. */
export const noticeSchema = z.object({
  type: text,
  code: code.pipe(z.string().min(1)),
  status: code,
  updated_at: nullableText,
  pushed_at: nullableText,
  reason_text: nullableText,
  /** What the carrier weighed. */
  weight: z.coerce.number().positive().transform(Math.round).nullable().catch(null),
});

/** An empty list while no address is registered. */
export const webhookSchema = z
  .union([z.object({ webhook_url: nullableText }), z.array(z.unknown())])
  .nullish()
  .transform((data) => (data && 'webhook_url' in data ? data.webhook_url : null));
