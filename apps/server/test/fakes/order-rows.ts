import { QueryTypes, type Sequelize } from 'sequelize';

const insert = async (sequelize: Sequelize, table: string, columns: Readonly<Record<string, unknown>>) => {
  const row = { created_at: new Date(), updated_at: new Date(), ...columns };
  const names = Object.keys(row);
  const [added] = await sequelize.query<{ id: number }>(
    `INSERT INTO ${table} (${names.join(', ')}) VALUES (${names.map((name) => `:${name}`).join(', ')}) RETURNING id`,
    { replacements: row, type: QueryTypes.SELECT },
  );
  return added!.id;
};

/** A deposit of 200,000 is due on an order of 1,000,000 VND with one of each product, unless a test says otherwise. */
export const addOrder = async (
  sequelize: Sequelize,
  products: readonly number[],
  columns: Readonly<Record<string, unknown>> = {},
) => {
  const id = await insert(sequelize, 'orders."order"', {
    user_id: 1,
    subtotal_vnd: 1_000_000,
    total_vnd: 1_000_000,
    upfront_due_vnd: 200_000,
    payment_plan: 'deposit',
    requires_collection_confirmation: true,
    recipient_name: 'Nguyễn Văn A',
    phone: '0900000000',
    address: '-',
    city: '-',
    ...columns,
  });
  const lineIds: number[] = [];
  for (const productId of products)
    lineIds.push(
      await insert(sequelize, 'orders.order_item', {
        order_id: id,
        product_id: productId,
        product_name: 'RX-78-2',
        image_url: '/a.webp',
        quantity: 1,
        unit_price_vnd: 1_000_000,
      }),
    );
  return { id, lineIds };
};

export const addWaybill = (sequelize: Sequelize, orderId: number, status = 'AWAITING_PICKUP') =>
  insert(sequelize, 'shipping.order_shipment', {
    order_id: orderId,
    status,
    mode: 'simulate',
    request_key: `waybill-${orderId}`,
    recipient_snapshot: '{}',
    package_snapshot: '{}',
    shipping_fee_vnd: 0,
    fee_payer: 'shop',
    cod_amount_vnd: 800_000,
    product_balance_vnd: 800_000,
  });
