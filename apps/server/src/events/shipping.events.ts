import { z } from 'zod';
import { defineEvent } from './define-event.js';

const shipmentSchema = z.object({ orderId: z.int().positive(), shipmentId: z.int().positive() });

/** A carrier has a waybill for this parcel. */
export const waybillBookedEvent = defineEvent('shipping.WaybillBooked.v1', shipmentSchema);

/** The parcel moved on, whoever said so. */
export const shipmentMovedEvent = defineEvent(
  'shipping.ShipmentMoved.v1',
  shipmentSchema.extend({
    status: z.enum([
      'AWAITING_PICKUP',
      'PICKED_UP',
      'IN_TRANSIT',
      'OUT_FOR_DELIVERY',
      'DELIVERED',
      'DELIVERY_FAILED',
      'RETURNING',
      'RETURNED',
      'EXCEPTION',
      'CANCELLED',
      'CREATED',
    ]),
    reason: z.string().nullable(),
  }),
);

/** Staff have to look: the carrier refused the parcel, or did not say whether it took it. */
export const waybillFailedEvent = defineEvent(
  'shipping.WaybillFailed.v1',
  z.object({
    orderId: z.int().positive(),
    parcelIndex: z.int().positive(),
    /** The same for every try with the same request, so that staff are told once. */
    requestKey: z.string(),
    reason: z.string(),
    /** The waybill may exist: look it up at the carrier before trying again. */
    isUnanswered: z.boolean(),
  }),
);

/** The carrier weighed far more than was booked: it costs extra, and a product probably has a wrong size. */
export const parcelHeavierEvent = defineEvent(
  'shipping.ParcelHeavier.v1',
  shipmentSchema.extend({ bookedWeightGram: z.int(), carrierWeightGram: z.int() }),
);
