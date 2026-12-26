import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import type { ISupplier } from '../../../../domain/suppliers/supplier.js';
import { type ISupplierRepository, SUPPLIER_REPOSITORY } from '../../ports/supplier.repository.interface.js';
import { ListSupplierOptionsQuery } from './list-supplier-options.query.js';

@QueryHandler(ListSupplierOptionsQuery)
export class ListSupplierOptionsHandler implements IQueryHandler<ListSupplierOptionsQuery> {
  constructor(@Inject(SUPPLIER_REPOSITORY) private readonly suppliers: ISupplierRepository) {}

  execute(): Promise<ISupplier[]> {
    return this.suppliers.listActive();
  }
}
