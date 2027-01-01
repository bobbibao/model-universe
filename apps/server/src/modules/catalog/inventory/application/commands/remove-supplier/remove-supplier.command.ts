import { Command } from '@nestjs/cqrs';

export class RemoveSupplierCommand extends Command<void> {
  constructor(readonly supplierId: number) {
    super();
  }
}
