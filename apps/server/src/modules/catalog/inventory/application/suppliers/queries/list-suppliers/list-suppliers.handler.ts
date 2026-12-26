import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import type { IPage } from '#common/application/page.interface.js';
import type { ISupplier } from '../../../../domain/suppliers/supplier.js';
import { type ISupplierRepository, SUPPLIER_REPOSITORY } from '../../ports/supplier.repository.interface.js';
import { ListSuppliersQuery } from './list-suppliers.query.js';

@QueryHandler(ListSuppliersQuery)
export class ListSuppliersHandler implements IQueryHandler<ListSuppliersQuery> {
  constructor(@Inject(SUPPLIER_REPOSITORY) private readonly suppliers: ISupplierRepository) {}

  execute({ search }: ListSuppliersQuery): Promise<IPage<ISupplier>> {
    return this.suppliers.search(search);
  }
}
