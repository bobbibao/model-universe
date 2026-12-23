import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { ProductsModule } from '../products/index.js';
import { STOCK_LEDGER } from './application/ports/stock.ledger.interface.js';
import { SequelizeStockLedger } from './infrastructure/persistence/sequelize-stock.ledger.js';
import { StockMovementModel } from './infrastructure/persistence/stock-movement.model.js';
import { StockFacade } from './stock.facade.js';

@Module({
  imports: [ProductsModule, SequelizeModule.forFeature([StockMovementModel])],
  providers: [{ provide: STOCK_LEDGER, useClass: SequelizeStockLedger }, StockFacade],
  exports: [StockFacade],
})
export class InventoryModule {}
