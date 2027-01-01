import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { SequelizeModule } from '@nestjs/sequelize';
import { PoliciesModule } from '../../operations/policies/index.js';
import { ProductsModule } from '../products/index.js';
import { AdjustStockHandler } from './application/commands/adjust-stock/adjust-stock.handler.js';
import { ReceiveStockHandler } from './application/commands/receive-stock/receive-stock.handler.js';
import { RemoveSupplierHandler } from './application/commands/remove-supplier/remove-supplier.handler.js';
import { SaveSupplierHandler } from './application/commands/save-supplier/save-supplier.handler.js';
import { TransferStockHandler } from './application/commands/transfer-stock/transfer-stock.handler.js';
import { STOCK_ADJUSTMENT_REPOSITORY } from './application/ports/stock-adjustment.repository.interface.js';
import { STOCK_IMPORT_REPOSITORY } from './application/ports/stock-import.repository.interface.js';
import { STOCK_TRANSFER_REPOSITORY } from './application/ports/stock-transfer.repository.interface.js';
import { STOCK_LOT_REPOSITORY } from './application/ports/stock-lot.repository.interface.js';
import { STOCK_LEDGER } from './application/ports/stock.ledger.interface.js';
import { SUPPLIER_REPOSITORY } from './application/ports/supplier.repository.interface.js';
import { GetStockImportHandler } from './application/queries/get-stock-import/get-stock-import.handler.js';
import { ListStockAdjustmentsHandler } from './application/queries/list-stock-adjustments/list-stock-adjustments.handler.js';
import { ListStockLotsHandler } from './application/queries/list-stock-lots/list-stock-lots.handler.js';
import { ListStockImportsHandler } from './application/queries/list-stock-imports/list-stock-imports.handler.js';
import { ListSupplierOptionsHandler } from './application/queries/list-supplier-options/list-supplier-options.handler.js';
import { ListSuppliersHandler } from './application/queries/list-suppliers/list-suppliers.handler.js';
import { MOVEMENT_READER } from './application/ports/movement.reader.interface.js';
import { StockImportPresenter } from './application/services/stock-import.presenter.js';
import { StockAdjuster } from './application/services/stock.adjuster.js';
import { StockHistory } from './application/services/stock.history.js';
import { StockMover } from './application/services/stock.mover.js';
import { StockReceiver } from './application/services/stock.receiver.js';
import { StockAdjustmentRepository } from './infrastructure/persistence/stock/stock-adjustment.repository.js';
import { StockImportRepository } from './infrastructure/persistence/imports/stock-import.repository.js';
import { StockTransferRepository } from './infrastructure/persistence/stock/stock-transfer.repository.js';
import { StockLotRepository } from './infrastructure/persistence/stock/stock-lot.repository.js';
import { StockLedger } from './infrastructure/persistence/stock/stock.ledger.js';
import { SupplierRepository } from './infrastructure/persistence/imports/supplier.repository.js';
import { MovementReader } from './infrastructure/persistence/stock/movement.reader.js';
import { StockAdjustmentModel } from './infrastructure/persistence/stock/stock-adjustment.model.js';
import { StockImportItemModel } from './infrastructure/persistence/imports/stock-import-item.model.js';
import { StockImportModel } from './infrastructure/persistence/imports/stock-import.model.js';
import { StockLotModel } from './infrastructure/persistence/stock/stock-lot.model.js';
import { StockLotUseModel } from './infrastructure/persistence/stock/stock-lot-use.model.js';
import { StockMovementModel } from './infrastructure/persistence/stock/stock-movement.model.js';
import { StockTransferModel } from './infrastructure/persistence/stock/stock-transfer.model.js';
import { SupplierModel } from './infrastructure/persistence/imports/supplier.model.js';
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
  ListStockLotsHandler,
  GetStockImportHandler,
  ListStockAdjustmentsHandler,
];

@Module({
  imports: [
    CqrsModule,
    IdentityModule,
    PoliciesModule,
    ProductsModule,
    SequelizeModule.forFeature([
      StockMovementModel,
      StockLotModel,
      StockLotUseModel,
      SupplierModel,
      StockImportModel,
      StockImportItemModel,
      StockAdjustmentModel,
      StockTransferModel,
    ]),
  ],
  controllers: [SupplierController, StockController],
  providers: [
    { provide: STOCK_LEDGER, useClass: StockLedger },
    { provide: STOCK_LOT_REPOSITORY, useClass: StockLotRepository },
    { provide: SUPPLIER_REPOSITORY, useClass: SupplierRepository },
    { provide: STOCK_IMPORT_REPOSITORY, useClass: StockImportRepository },
    { provide: STOCK_ADJUSTMENT_REPOSITORY, useClass: StockAdjustmentRepository },
    { provide: STOCK_TRANSFER_REPOSITORY, useClass: StockTransferRepository },
    { provide: MOVEMENT_READER, useClass: MovementReader },
    StockAdjuster,
    StockHistory,
    StockMover,
    StockReceiver,
    StockImportPresenter,
    ...HANDLERS,
    StockFacade,
  ],
  exports: [StockFacade],
})
export class InventoryModule {}
