import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ProductAdder } from '../../product.adder.js';
import { AddProductCommand } from './add-product.command.js';

@CommandHandler(AddProductCommand)
export class AddProductHandler implements ICommandHandler<AddProductCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    private readonly adder: ProductAdder,
  ) {}

  execute({ product, editor }: AddProductCommand): Promise<number> {
    return this.unitOfWork.run((transaction) => this.adder.addAt(product, editor, transaction));
  }
}
