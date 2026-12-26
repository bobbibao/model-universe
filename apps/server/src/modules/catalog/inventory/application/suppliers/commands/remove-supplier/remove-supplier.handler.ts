import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError, NotFoundError } from '#common/domain/errors.js';
import { ProductsFacade } from '../../../../../products/index.js';
import {
  type IStockImportRepository,
  STOCK_IMPORT_REPOSITORY,
} from '../../../imports/ports/stock-import.repository.interface.js';
import { type ISupplierRepository, SUPPLIER_REPOSITORY } from '../../ports/supplier.repository.interface.js';
import { RemoveSupplierCommand } from './remove-supplier.command.js';

@CommandHandler(RemoveSupplierCommand)
export class RemoveSupplierHandler implements ICommandHandler<RemoveSupplierCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(SUPPLIER_REPOSITORY) private readonly suppliers: ISupplierRepository,
    @Inject(STOCK_IMPORT_REPOSITORY) private readonly stockImports: IStockImportRepository,
    private readonly products: ProductsFacade,
  ) {}

  execute({ supplierId }: RemoveSupplierCommand): Promise<void> {
    return this.unitOfWork.run(async (transaction) => {
      if (!(await this.suppliers.lock(supplierId, transaction))) throw new NotFoundError('The supplier was not found.');
      if (
        (await this.products.hasProductsOf(supplierId, transaction)) ||
        (await this.stockImports.hasAnyOfSupplier(supplierId, transaction))
      )
        throw new ConflictError('The supplier has products or receipts. Set it to inactive instead.', {
          reason: 'SUPPLIER_IN_USE',
        });
      await this.suppliers.remove(supplierId, transaction);
    });
  }
}
