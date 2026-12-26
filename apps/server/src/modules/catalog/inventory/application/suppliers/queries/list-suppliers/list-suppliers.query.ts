import { Query } from '@nestjs/cqrs';
import type { IPage } from '#common/application/page.interface.js';
import type { ISupplier } from '../../../../domain/suppliers/supplier.js';
import type { ISupplierSearch } from '../../ports/supplier.repository.interface.js';

export class ListSuppliersQuery extends Query<IPage<ISupplier>> {
  constructor(readonly search: ISupplierSearch) {
    super();
  }
}
