import { Command } from '@nestjs/cqrs';
import type { ISupplier, ISupplierDetails } from '../../../../domain/suppliers/supplier.js';

/** Without an id it adds one. */
export class SaveSupplierCommand extends Command<ISupplier> {
  constructor(
    readonly details: ISupplierDetails,
    readonly supplierId?: number,
  ) {
    super();
  }
}
