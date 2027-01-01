import { randomUUID } from 'node:crypto';
import type { Sequelize } from 'sequelize';
import { addOrder } from '#test/fakes/order-rows.js';
import { insertRow } from '#test/support/insert-row.js';
import { application } from '#test/partners/marketplace/marketplace-testbed.js';
import { asset } from '#test/partners/trade-in/trade-in-testbed.js';

/** Something of a customer that the site finds by an id in the address. */
export interface IOwnRow {
  readonly table: string;
  readonly add: (sequelize: Sequelize, userId: number, productId: number) => Promise<number>;
}

const row =
  (table: string, columns: (userId: number, productId: number) => Readonly<Record<string, unknown>>): IOwnRow['add'] =>
  (sequelize, userId, productId) => {
    const now = { created_at: new Date(), updated_at: new Date() };
    return insertRow(sequelize, table, { user_id: userId, ...now, ...columns(userId, productId) });
  };
const own = (table: string, columns: Parameters<typeof row>[1]): IOwnRow => ({ table, add: row(table, columns) });
const json = JSON.stringify;
const asked = () => ({ request_key: randomUUID(), request_digest: '-' });

const addSeller = row('marketplace.partner_profile', () => ({
  ...{ ...asked(), status: 'verified', application: json(application), current_evidence_ids: '[]' },
}));

/** By the name the id has in the address. */
export const OWN_ROWS: Readonly<Record<string, IOwnRow>> = {
  addressId: own('identity.customer_address', () => ({
    ...{ label: 'Nhà', request_key: randomUUID() },
    shipping: json({
      recipientName: 'Nguyễn An',
      phone: '0901234567',
      address: '12 Lê Lợi',
      ward: 'Bến Nghé',
      district: '',
      city: 'TP.HCM',
      note: '',
    }),
  })),
  claimId: own('loyalty.loyalty_claim', () => ({
    ...{ transaction_reference: randomUUID(), transaction_date: new Date(), claimed_vnd: 1_000_000 },
  })),
  contractId: own('trade_in.pawn_contract', () => ({ ...asked(), asset: json(asset) })),
  factId: {
    table: 'agent_gateway.customer_fact',
    add: (sequelize, userId) =>
      insertRow(sequelize, 'agent_gateway.customer_fact', {
        ...{ user_id: userId, kind: 'interest', text: randomUUID(), quote: 'Tôi thích Zeta', learned_at: new Date() },
      }),
  },
  fileId: {
    table: 'media.media_object',
    add: (sequelize, userId) =>
      insertRow(sequelize, 'media.media_object', {
        ...{
          upload_id: randomUUID(),
          key: `private/${randomUUID()}`,
          purpose: 'reservation_payment',
          original_name: 'a.webp',
        },
        ...{ mime_type: 'image/webp', size_bytes: 10, sha256: randomUUID(), uploaded_by_user_id: userId },
        created_at: new Date(),
      }),
  },
  itemId: own('engagement.wishlist_item', (_, productId) => ({ product_id: productId })),
  listingId: {
    table: 'products.product',
    add: async (sequelize, userId, productId) => {
      const partnerId = await addSeller(sequelize, userId, productId);
      await sequelize.query(
        `UPDATE products.product SET partner_id = :partnerId, listing_status = 'draft', listing_version = 1 WHERE id = :productId`,
        { replacements: { partnerId, productId } },
      );
      return productId;
    },
  },
  noticeId: {
    table: 'notifications.commerce_notification',
    add: (sequelize, userId) =>
      insertRow(sequelize, 'notifications.commerce_notification', {
        ...{ user_id: userId, dedupe_key: randomUUID(), kind: 'order_confirmed', entity_id: 1, details: '{}' },
        created_at: new Date(),
      }),
  },
  orderId: {
    table: 'orders."order"',
    add: async (sequelize, userId, productId) => (await addOrder(sequelize, [productId], { user_id: userId })).id,
  },
  partnerId: { table: 'marketplace.partner_profile', add: addSeller },
  redemptionId: own('loyalty.loyalty_redemption', (_, productId) => ({
    ...{ request_key: randomUUID(), reward_key: `gift:${productId}`, points_cost: 10, gift_product_id: productId },
    reward_snapshot: '{}',
  })),
  requestId: own('trade_in.buyback_request', () => ({ ...asked(), asset: json(asset) })),
  reservationId: own('reservations.reservation', (_, productId) => ({
    ...{ product_id: productId, product_name: 'RX-78-2', image_url: '/a.webp', quantity: 1, policy_version: 1 },
    ...{ unit_price_vnd: 1_000_000, total_vnd: 1_000_000, request_key: randomUUID(), model_snapshot: '{}' },
  })),
  returnId: {
    table: 'returns.return_request',
    add: async (sequelize, userId, productId) => {
      const { id: orderId } = await addOrder(sequelize, [productId], { user_id: userId, status: 'DELIVERED' });
      return row('returns.return_request', () => ({ order_id: orderId }))(sequelize, userId, productId);
    },
  },
  sessionId: own('checkout.checkout_session', () => ({
    ...{ request_key: randomUUID(), payment_plan: 'full', total_vnd: 1_000_000 },
    payload: json({
      ...{ items: [], paymentPlan: 'full' },
      plan: { recipient: { recipientName: 'Nguyễn An', phone: '0901234567' }, lines: [] },
    }),
    ...{ upfront_due_vnd: 1_000_000, expires_at: new Date(Date.now() + 600_000) },
  })),
};
