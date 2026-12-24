import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ProductAdder } from '../../services/product.adder.js';
import { ProductPlacer } from '../../services/product.placer.js';
import { AddProductCommand } from './add-product.command.js';

@CommandHandler(AddProductCommand)
export class AddProductHandler implements ICommandHandler<AddProductCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    private readonly placer: ProductPlacer,
    private readonly adder: ProductAdder,
  ) {}

  execute({ product: { place: choice, ...product }, editor }: AddProductCommand): Promise<number> {
    return this.unitOfWork.run(async (transaction) => {
      await this.placer.lock(transaction);
      const place = await this.placer.place(choice, product.sheet, null, transaction);
      return this.adder.add({ ...product, place }, editor, transaction);
    });
  }
}
