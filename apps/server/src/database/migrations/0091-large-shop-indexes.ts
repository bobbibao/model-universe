import type { IMigration } from '../migration.interface.js';

// Every one of these was read from the first row to the last for each product, customer or order that was asked for.
const INDEXES = `
create index if not exists order_item_product_id on orders.order_item (product_id);
create index if not exists return_request_order_id on returns.return_request (order_id);
create index if not exists return_request_user_id on returns.return_request (user_id);
create index if not exists return_item_return_request_id on returns.return_item (return_request_id);
create index if not exists review_product_id_created_at on engagement.review (product_id, created_at);
create index if not exists review_user_id on engagement.review (user_id);
create index if not exists loyalty_ledger_user_id_id on loyalty.loyalty_ledger (user_id, id);
create index if not exists coupon_owner_user_id on loyalty.coupon (owner_user_id) where owner_user_id is not null;
create index if not exists product_discount_product_id on pricing.product_discount (product_id);
create index if not exists product_image_product_id on products.product_image (product_id);
`;

export const up: IMigration['up'] = async ({ sequelize, transaction }) => {
  await sequelize.query(INDEXES, { transaction });
};
