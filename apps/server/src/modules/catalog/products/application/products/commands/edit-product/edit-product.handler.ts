import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ProductEditor } from '../../product.editor.js';
import { EditProductCommand } from './edit-product.command.js';

@CommandHandler(EditProductCommand)
export class EditProductHandler implements ICommandHandler<EditProductCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    private readonly editor: ProductEditor,
  ) {}

  async execute({ productId, changes, editor }: EditProductCommand): Promise<void> {
    await this.unitOfWork.run((transaction) => this.editor.edit(productId, changes, editor, transaction));
  }
}
