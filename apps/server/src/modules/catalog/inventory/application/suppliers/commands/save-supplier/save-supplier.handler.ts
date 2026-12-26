import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { NotFoundError } from '#common/domain/errors.js';
import type { ISupplier } from '../../../../domain/suppliers/supplier.js';
import { type ISupplierRepository, SUPPLIER_REPOSITORY } from '../../ports/supplier.repository.interface.js';
import { SaveSupplierCommand } from './save-supplier.command.js';

@CommandHandler(SaveSupplierCommand)
export class SaveSupplierHandler implements ICommandHandler<SaveSupplierCommand> {
  constructor(@Inject(SUPPLIER_REPOSITORY) private readonly suppliers: ISupplierRepository) {}

  async execute({ details, supplierId }: SaveSupplierCommand): Promise<ISupplier> {
    if (supplierId === undefined) return this.suppliers.add(details);
    const saved = await this.suppliers.update(supplierId, details);
    if (!saved) throw new NotFoundError('The supplier was not found.');
    return saved;
  }
}
