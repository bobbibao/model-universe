import { z } from 'zod';
import { RETURN_REASONS } from '../../../../sales/returns/index.js';
import { customerPath } from '../../domain/assistant/customer-path.js';

const POSTGRES_INTEGER_MAX = 2_147_483_647;

const id = z.int().min(1).max(POSTGRES_INTEGER_MAX);
const quantity = z.int().min(1).max(999);
const text = (max: number) => z.string().trim().max(max).optional();

/**
 * What the assistant may prepare. Each is a proposal: the browser of the customer shows it, the customer changes and
 * confirms it, and only then the ordinary route of the shop is asked, with all its own checks.
 */
export const customerActionSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('navigate'), path: z.string().refine((path) => customerPath(path) !== null) }),
  z.object({ kind: z.literal('cart_add'), productId: id, quantity }),
  z.object({ kind: z.literal('cart_update'), productId: id, quantity }),
  z.object({ kind: z.literal('cart_remove'), productId: id }),
  z.object({ kind: z.literal('cart_clear') }),
  z.object({ kind: z.literal('wishlist_add'), productId: id }),
  z.object({ kind: z.literal('wishlist_remove'), wishlistItemId: id }),
  z.object({ kind: z.literal('apply_coupon'), code: z.string().trim().min(1).max(80) }),
  z.object({
    kind: z.literal('contact'),
    name: text(120),
    email: text(254),
    phone: text(30),
    company: text(120),
    message: text(2000),
  }),
  z.object({
    kind: z.literal('review'),
    productId: id,
    rating: z.int().min(1).max(5).optional(),
    title: text(120),
    content: text(2000),
  }),
  z.object({ kind: z.literal('cancel_order'), orderId: id, note: text(500) }),
  z.object({
    kind: z.literal('return_request'),
    orderId: id,
    returnItems: z
      .array(z.object({ orderItemId: id, quantity, reason: z.enum(RETURN_REASONS) }))
      .min(1)
      .max(30),
    note: text(500),
  }),
  z.object({
    kind: z.literal('update_profile'),
    firstName: text(80),
    lastName: text(80),
    phone: text(30),
    address: text(500),
  }),
  z.object({
    kind: z.literal('checkout'),
    shipping: z
      .object({
        recipientName: text(500),
        phone: text(500),
        address: text(500),
        ward: text(500),
        district: text(500),
        city: text(500),
        note: text(500),
      })
      .optional(),
  }),
  z.object({ kind: z.literal('logout') }),
]);
export type CustomerAction = z.output<typeof customerActionSchema>;

const filterText = (max: number) => z.string().trim().max(max).optional().catch(undefined);
const amount = z.int().min(0).max(POSTGRES_INTEGER_MAX).optional().catch(undefined);

/** What the assistant may read of the shop. A filter that makes no sense is left out. */
export const customerReadSchema = z.object({
  kind: z.enum([
    'search_products',
    'catalog_filters',
    'product_details',
    'product_reviews',
    'store_policies',
    'my_orders',
    'my_order',
    'my_wishlist',
    'return_options',
    'review_eligibility',
    'cart_quote',
  ]),
  /** Parts of the store policies; all of them when it names none. */
  topics: z.array(z.string().max(40)).max(20).optional().catch(undefined),
  q: filterText(160),
  productId: id.optional().catch(undefined),
  orderId: id.optional().catch(undefined),
  page: z.int().min(1).max(100).catch(1),
  brand: filterText(100),
  category: filterText(100),
  scale: filterText(30),
  condition: filterText(40),
  /** Built already, or still to be built. */
  assembled: z.boolean().optional().catch(undefined),
  inStock: z.boolean().optional().catch(undefined),
  channel: z.enum(['web', 'outlet']).optional().catch(undefined),
  minPrice: amount,
  maxPrice: amount,
  sort: z.enum(['newest', 'price_asc', 'price_desc', 'name', 'best_selling', 'rating']).catch('best_selling'),
});
export type CustomerRead = z.output<typeof customerReadSchema>;

const list = z.array(z.unknown()).catch([]);

/** What the agent answers in one round: reads it needs first, or its answer with proposals. */
export const customerDecisionSchema = z.object({
  reads: list,
  actions: list,
  productIds: list,
  answer: z.string().trim().catch(''),
  route: z.record(z.string(), z.unknown()).optional().catch(undefined),
  /** Who answered: `code` and `reflex` are no model. */
  tier: z.string().optional().catch(undefined),
  /** The customer asked for a person. */
  handoff: z.boolean().optional().catch(undefined),
  /** The agent wants to hear what becomes of this answer. */
  turnId: z.string().max(64).optional().catch(undefined),
});

/** A model fills every field of its form, most with `null`. */
export const withoutNulls = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(withoutNulls);
  if (typeof value !== 'object' || value === null) return value;
  return Object.fromEntries(
    Object.entries(value).flatMap(([name, item]) => (item === null ? [] : [[name, withoutNulls(item)]])),
  );
};
