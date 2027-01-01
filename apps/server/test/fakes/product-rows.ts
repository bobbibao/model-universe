import { randomUUID } from 'node:crypto';
import type { Sequelize } from 'sequelize';
import { insertRow } from '#test/support/insert-row.js';

/**
 * A published product of the shop: list price 1,000,000 VND, cost 500,000 VND and 5 in stock, unless a test says
 * otherwise. The names are those of the table.
 */
export const addProduct = async (sequelize: Sequelize, columns: Readonly<Record<string, unknown>> = {}) => {
  const uuid = randomUUID();
  return insertRow(sequelize, 'products.product', {
    uuid,
    slug: uuid,
    sku: uuid,
    name: 'RX-78-2',
    brand_name: 'Bandai',
    image_url: '/rx-78-2.webp',
    price_vnd: 1_000_000,
    import_price_vnd: 500_000,
    stock: 5,
    created_at: new Date(),
    updated_at: new Date(),
    ...columns,
  });
};
