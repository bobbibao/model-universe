import { z } from 'zod';
import { personal } from '#platform/http/personal.js';
import { bankReferenceSchema, idSchema } from '#platform/http/request.schema.js';
import { MAX_CART_LINES, MAX_LINE_QUANTITY } from '../../domain/cart.js';
import type { IDirectSaleRequest } from '../../domain/direct-sale.js';
import { phoneSchema, requestKeySchema } from './checkout.dto.js';

const MAX_VND = 2_147_483_647;
const STREET_MIN = 4;
const text = (length: number) => z.string().trim().max(length).default('');

const paymentSchema = z.object({
  method: z.enum(['CASH', 'BANK_TRANSFER']),
  /** The number of the cash receipt or of the bank transfer. */
  externalReference: bankReferenceSchema,
  /** Staff hold the whole price in their hands or saw it on the bank statement. */
  isMoneyVerified: z.literal(true),
});

export const sellDirectlySchema = z
  .object({
    /** Made once for each sale, so that sending it twice never makes two. */
    requestKey: requestKeySchema,
    channel: z.enum(['COUNTER', 'ASSISTED']),
    fulfillment: z.enum(['HANDOVER', 'DELIVERY']),
    customerUserId: idSchema.nullable().default(null),
    recipient: z
      .object({
        recipientName: text(150),
        phone: phoneSchema.or(z.literal('')).default(''),
        address: text(500),
        city: text(150),
      })
      .prefault({}),
    note: text(500),
    items: z
      .array(z.object({ productId: idSchema, quantity: z.int().min(1).max(MAX_LINE_QUANTITY) }))
      .min(1)
      .max(MAX_CART_LINES)
      .refine((items) => new Set(items.map(({ productId }) => productId)).size === items.length, {
        error: 'Name every product once.',
      }),
    /** The total staff read to the customer; the sale is refused when it costs something else by now. */
    expectedTotalVnd: z.int().min(1).max(MAX_VND),
    /** `null`: the customer pays on delivery. */
    payment: paymentSchema.nullable(),
  })
  .refine(({ fulfillment, payment }) => fulfillment === 'DELIVERY' || payment !== null, {
    path: ['payment'],
    error: 'Goods are handed over only after they were paid in full.',
  })
  .refine(
    ({ fulfillment, recipient: { recipientName, phone, address, city } }) =>
      fulfillment === 'HANDOVER' || (recipientName && phone && address.length >= STREET_MIN && city),
    { path: ['recipient'], error: 'A delivery needs a name, a phone number, an address and a province.' },
  );
export type SellDirectlyDto = z.output<typeof sellDirectlySchema>;

export const toDirectSale = ({ note, payment, ...sale }: Omit<SellDirectlyDto, 'requestKey'>): IDirectSaleRequest => ({
  ...sale,
  note: note === '' ? null : note,
  payment: payment && { method: payment.method, externalReference: payment.externalReference },
});

export const findCustomersSchema = z.object({ q: z.string().trim().min(2).max(150) });
export type FindCustomersDto = z.output<typeof findCustomersSchema>;

export const customerMatchesResponseSchema = z.array(
  z.object({
    id: z.int(),
    name: personal(z.string()),
    email: personal(z.string()),
    phone: personal(z.string().nullable()),
  }),
);
export type CustomerMatchesDto = z.output<typeof customerMatchesResponseSchema>;
