import { z } from 'zod';
import { HOLD_STATUSES } from '../../sales/reservations/index.js';
import { CONTACT_SOURCES } from './contact-book.policy.js';

const id = z.int();
const vnd = z.int();
const count = z.int();
const time = z.iso.datetime();
const tier = z.object({ name: z.string(), points: count });
/** Where the shop saw it, how often, and when last. */
const seen = { value: z.string(), sources: z.array(z.enum(CONTACT_SOURCES)), uses: count, lastAt: time };

export const customerPageResponseSchema = z.object({
  account: z.object({
    id,
    email: z.string(),
    firstName: z.string(),
    lastName: z.string(),
    phone: z.string().nullable(),
    address: z.string().nullable(),
    gender: z.enum(['M', 'F']).nullable(),
    avatar: z.string().nullable(),
    role: z.enum(['USER', 'STAFF', 'ADMIN']),
    isActive: z.boolean(),
    isGoogleLinked: z.boolean(),
    createdAt: time,
  }),
  stats: z.object({
    orders: count,
    delivered: count,
    open: count,
    cancelled: count,
    /** Of the delivered orders. */
    spentVnd: vnd,
    averageOrderVnd: vnd.nullable(),
    discountVnd: vnd,
    lastDeliveredAt: time.nullable(),
    returns: count,
    wishlist: count,
  }),
  /** The latest ones. */
  orders: z.array(
    z.object({
      id,
      status: z.enum(['PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED']),
      totalVnd: vnd,
      couponCode: z.string().nullable(),
      createdAt: time,
      items: z.array(z.object({ productName: z.string(), quantity: count })),
    }),
  ),
  topProducts: z.array(z.object({ productId: id, name: z.string(), quantity: count })),
  phones: z.array(z.object({ ...seen, names: z.array(z.string()) })),
  addresses: z.array(z.object(seen)),
  loyalty: z.object({
    available: count,
    lifetime: count,
    tier,
    nextTier: tier.nullable(),
    history: z.array(
      z.object({
        id,
        kind: z.enum(['earn', 'reverse', 'redeem', 'adjust', 'historical', 'checkin', 'wheel', 'mission']),
        balanceDelta: count,
        lifetimeDelta: count,
        reason: z.string(),
        details: z.record(z.string(), z.unknown()),
        createdAt: time,
      }),
    ),
  }),
  /** The codes only this customer can use. */
  vouchers: z.array(
    z.object({
      code: z.string(),
      title: z.string(),
      benefitType: z.enum(['product', 'freeship']),
      discountPercent: z.number(),
      fixedAmountVnd: vnd.nullable(),
      expiresAt: time,
    }),
  ),
  holds: z.array(
    z.object({
      id,
      productName: z.string(),
      status: z.enum(HOLD_STATUSES),
      totalVnd: vnd,
      paidVnd: vnd,
      createdAt: time,
    }),
  ),
  returns: z.array(
    z.object({ id, orderId: id, status: z.enum(['REQUESTED', 'RECEIVED', 'REJECTED']), createdAt: time }),
  ),
  messages: z.array(z.object({ id, message: z.string(), status: z.enum(['NEW', 'HANDLED']), createdAt: time })),
});
export type CustomerPageDto = z.output<typeof customerPageResponseSchema>;
