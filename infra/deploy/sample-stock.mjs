// Staging only: gives every model that is sold out a few units to buy. They come in as receipts, like in the admin site,
// so stock, lots and the history agree. Reads nothing but the database; running it again does nothing more.
//   docker exec -i mu-staging-api-1 node --input-type=module - <infra/deploy/sample-stock.mjs
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { CommandBus } from '@nestjs/cqrs';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';

const { AppModule } = await import(`${process.cwd()}/dist/src/app.module.js`);
const { ReceiveStockCommand } = await import(
  `${process.cwd()}/dist/src/modules/catalog/inventory/application/commands/receive-stock/receive-stock.command.js`
);

const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] });
const sequelize = app.get(Sequelize);
const commands = app.get(CommandBus);
const rows = (sql) => sequelize.query(sql, { type: QueryTypes.SELECT });

const [owner] = await rows(`SELECT id FROM identity."user" WHERE role = 'ADMIN' ORDER BY id LIMIT 1`);
const models = await rows(`
  SELECT id, sku, item_type_key AS "itemType", price_vnd AS "priceVnd", import_price_vnd AS "costVnd"
  FROM products.product WHERE stock = 0 AND NOT is_archived AND partner_id IS NULL AND kind = 'model' ORDER BY id`);

const roundVnd = (vnd) => Math.max(1000, Math.round(vnd / 1000) * 1000);
let filled = 0;
const refused = new Map();
for (const { id, itemType, priceVnd, costVnd } of models) {
  const cost = costVnd > 0 ? costVnd : roundVnd(priceVnd * 0.65);
  // A used model is one of its kind. Some new ones come in twice at different prices, for the figures of cost.
  const lots =
    itemType === 'preowned'
      ? [[1, cost]]
      : id % 3
        ? [[5, cost]]
        : [
            [3, cost],
            [4, roundVnd(cost * 1.1)],
          ];
  try {
    for (const [index, [quantity, importPriceVnd]] of lots.entries())
      await commands.execute(
        new ReceiveStockCommand(
          {
            supplierId: null,
            source: 'purchase',
            note: 'Tồn kho mẫu',
            items: [{ productId: id, quantity, importPriceVnd }],
          },
          owner.id,
          `sample-stock-${id}-${index}`,
        ),
      );
    filled += 1;
  } catch (error) {
    const reason = error?.reason ?? error?.message ?? 'unknown';
    refused.set(reason, (refused.get(reason) ?? 0) + 1);
  }
}
console.log(`Có hàng: ${filled}/${models.length} mẫu đang hết.`);
for (const [reason, count] of refused) console.log(`Chưa nhập được ${count} mẫu: ${reason}`);
await app.close();
process.exit(0);
