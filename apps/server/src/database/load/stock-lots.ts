import type { Client } from 'pg';

/**
 * What the units on the shelf were bought for, which the old shop did not keep: the newest receipts of a product until
 * they cover its stock, and its import price for the units that no receipt is known for. Orders of the old shop have no
 * lots, so an admin still types what their goods cost. Goods of a partner have none either.
 */
export async function openStockLots(target: Client): Promise<void> {
  await target.query(`
    with receipt as (
      select item.product_id, item.quantity, item.import_price_vnd as price, import.created_at as received_at, item.id
        from inventory.stock_import_item item join inventory.stock_import import on import.id = item.stock_import_id
       where item.quantity > 0
      union all
      select product_id, quantity, unit_cost_vnd, created_at, id
        from products.catalog_intake where quantity > 0 and source_type <> 'supplier'
    ), counted as (
      select receipt.*, product.stock - coalesce(sum(receipt.quantity) over (
               partition by product.id order by receipt.received_at desc, receipt.id desc
               rows between unbounded preceding and 1 preceding), 0) as missing
        from products.product product join receipt on receipt.product_id = product.id
       where product.partner_id is null and product.stock > 0
    ), known as (
      select product_id, least(quantity, missing) as units, price, received_at from counted where missing > 0
    ), lot as (
      select * from known
      union all
      select product.id, product.stock - coalesce(sum(known.units), 0), product.import_price_vnd, product.created_at
        from products.product product left join known on known.product_id = product.id
       where product.partner_id is null
       group by product.id having product.stock > coalesce(sum(known.units), 0)
    )
    insert into inventory.stock_lot (product_id, quantity, units_left, unit_cost_vnd, received_at)
    select product_id, units, units, case when price > 0 then price end, received_at
      from lot order by received_at, product_id`);
}
