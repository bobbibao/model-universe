import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { SequelizeModule } from '@nestjs/sequelize';
import { ProductsModule } from '../products/index.js';
import { AdjustStockHandler } from './application/stock/commands/adjust-stock/adjust-stock.handler.js';
import { ReceiveStockHandler } from './application/imports/commands/receive-stock/receive-stock.handler.js';
import { RemoveSupplierHandler } from './application/suppliers/commands/remove-supplier/remove-supplier.handler.js';
import { SaveSupplierHandler } from './application/suppliers/commands/save-supplier/save-supplier.handler.js';
import { TransferStockHandler } from './application/stock/commands/transfer-stock/transfer-stock.handler.js';
import { STOCK_ADJUSTMENT_REPOSITORY } from './application/stock/ports/stock-adjustment.repository.interface.js';
import { STOCK_IMPORT_REPOSITORY } from './application/imports/ports/stock-import.repository.interface.js';
import { STOCK_TRANSFER_REPOSITORY } from './application/stock/ports/stock-transfer.repository.interface.js';
import { STOCK_LEDGER } from './application/stock/ports/stock.ledger.interface.js';
import { SUPPLIER_REPOSITORY } from './application/suppliers/ports/supplier.repository.interface.js';
import { GetStockImportHandler } from './application/imports/queries/get-stock-import/get-stock-import.handler.js';
import { ListStockAdjustmentsHandler } from './application/stock/queries/list-stock-adjustments/list-stock-adjustments.handler.js';
import { ListStockImportsHandler } from './application/imports/queries/list-stock-imports/list-stock-imports.handler.js';
import { ListSupplierOptionsHandler } from './application/suppliers/queries/list-supplier-options/list-supplier-options.handler.js';
import { ListSuppliersHandler } from './application/suppliers/queries/list-suppliers/list-suppliers.handler.js';
import { StockImportPresenter } from './application/imports/services/stock-import.presenter.js';
import { StockMover } from './application/stock/services/stock.mover.js';
import { SequelizeStockAdjustmentRepository } from './infrastructure/persistence/stock/sequelize-stock-adjustment.repository.js';
import { SequelizeStockImportRepository } from './infrastructure/persistence/imports/sequelize-stock-import.repository.js';
import { SequelizeStockTransferRepository } from './infrastructure/persistence/stock/sequelize-stock-transfer.repository.js';
import { SequelizeStockLedger } from './infrastructure/persistence/stock/sequelize-stock.ledger.js';
import { SequelizeSupplierRepository } from './infrastructure/persistence/suppliers/sequelize-supplier.repository.js';
import { StockAdjustmentModel } from './infrastructure/persistence/stock/stock-adjustment.model.js';
import { StockImportItemModel } from './infrastructure/persistence/imports/stock-import-item.model.js';
import { StockImportModel } from './infrastructure/persistence/imports/stock-import.model.js';
import { StockMovementModel } from './infrastructure/persistence/stock/stock-movement.model.js';
import { StockTransferModel } from './infrastructure/persistence/stock/stock-transfer.model.js';
import { SupplierModel } from './infrastructure/persistence/suppliers/supplier.model.js';
import { StockController } from './presentation/admin/stock.controller.js';
import { SupplierController } from './presentation/admin/supplier.controller.js';
import { StockFacade } from './stock.facade.js';
import { IdentityModule } from '../../customers/identity/index.js';

const HANDLERS = [
  SaveSupplierHandler,
  RemoveSupplierHandler,
  ReceiveStockHandler,
  AdjustStockHandler,
  TransferStockHandler,
  ListSuppliersHandler,
  ListSupplierOptionsHandler,
  ListStockImportsHandler,
  GetStockImportHandler,
  ListStockAdjustmentsHandler,
];

@Module({
  imports: [
    CqrsModule,
    IdentityModule,
    ProductsModule,
    SequelizeModule.forFeature([
      StockMovementModel,
      SupplierModel,
      StockImportModel,
      StockImportItemModel,
      StockAdjustmentModel,
      StockTransferModel,
    ]),
  ],
  controllers: [SupplierController, StockController],
  providers: [
    { provide: STOCK_LEDGER, useClass: SequelizeStockLedger },
    { provide: SUPPLIER_REPOSITORY, useClass: SequelizeSupplierRepository },
    { provide: STOCK_IMPORT_REPOSITORY, useClass: SequelizeStockImportRepository },
    { provide: STOCK_ADJUSTMENT_REPOSITORY, useClass: SequelizeStockAdjustmentRepository },
    { provide: STOCK_TRANSFER_REPOSITORY, useClass: SequelizeStockTransferRepository },
    StockMover,
    StockImportPresenter,
    ...HANDLERS,
    StockFacade,
  ],
  exports: [StockFacade],
})
export class InventoryModule {}
