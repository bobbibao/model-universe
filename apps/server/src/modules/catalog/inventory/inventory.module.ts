import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { SequelizeModule } from '@nestjs/sequelize';
import { ProductsModule } from '../products/index.js';
import { AdjustStockHandler } from './application/commands/adjust-stock/adjust-stock.handler.js';
import { ReceiveStockHandler } from './application/commands/receive-stock/receive-stock.handler.js';
import { RemoveSupplierHandler } from './application/commands/remove-supplier/remove-supplier.handler.js';
import { SaveSupplierHandler } from './application/commands/save-supplier/save-supplier.handler.js';
import { TransferStockHandler } from './application/commands/transfer-stock/transfer-stock.handler.js';
import { STAFF_DIRECTORY } from './application/ports/staff-directory.interface.js';
import { STOCK_ADJUSTMENT_REPOSITORY } from './application/ports/stock-adjustment.repository.interface.js';
import { STOCK_IMPORT_REPOSITORY } from './application/ports/stock-import.repository.interface.js';
import { STOCK_TRANSFER_REPOSITORY } from './application/ports/stock-transfer.repository.interface.js';
import { STOCK_LEDGER } from './application/ports/stock.ledger.interface.js';
import { SUPPLIER_REPOSITORY } from './application/ports/supplier.repository.interface.js';
import { GetStockImportHandler } from './application/queries/get-stock-import/get-stock-import.handler.js';
import { ListStockAdjustmentsHandler } from './application/queries/list-stock-adjustments/list-stock-adjustments.handler.js';
import { ListStockImportsHandler } from './application/queries/list-stock-imports/list-stock-imports.handler.js';
import { ListSupplierOptionsHandler } from './application/queries/list-supplier-options/list-supplier-options.handler.js';
import { ListSuppliersHandler } from './application/queries/list-suppliers/list-suppliers.handler.js';
import { StockImportPresenter } from './application/services/stock-import.presenter.js';
import { StockMover } from './application/services/stock.mover.js';
import { SequelizeStaffDirectory } from './infrastructure/persistence/sequelize-staff.directory.js';
import { SequelizeStockAdjustmentRepository } from './infrastructure/persistence/sequelize-stock-adjustment.repository.js';
import { SequelizeStockImportRepository } from './infrastructure/persistence/sequelize-stock-import.repository.js';
import { SequelizeStockTransferRepository } from './infrastructure/persistence/sequelize-stock-transfer.repository.js';
import { SequelizeStockLedger } from './infrastructure/persistence/sequelize-stock.ledger.js';
import { SequelizeSupplierRepository } from './infrastructure/persistence/sequelize-supplier.repository.js';
import { StockAdjustmentModel } from './infrastructure/persistence/stock-adjustment.model.js';
import { StockImportItemModel } from './infrastructure/persistence/stock-import-item.model.js';
import { StockImportModel } from './infrastructure/persistence/stock-import.model.js';
import { StockMovementModel } from './infrastructure/persistence/stock-movement.model.js';
import { StockTransferModel } from './infrastructure/persistence/stock-transfer.model.js';
import { SupplierModel } from './infrastructure/persistence/supplier.model.js';
import { StockController } from './presentation/admin/stock.controller.js';
import { SupplierController } from './presentation/admin/supplier.controller.js';
import { StockFacade } from './stock.facade.js';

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
    { provide: STAFF_DIRECTORY, useClass: SequelizeStaffDirectory },
    StockMover,
    StockImportPresenter,
    ...HANDLERS,
    StockFacade,
  ],
  exports: [StockFacade],
})
export class InventoryModule {}
