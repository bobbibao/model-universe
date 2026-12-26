import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { NotFoundError } from '#common/domain/errors.js';
import { ConditionsFacade } from '../../../../../conditions/index.js';
import type { ItemType } from '../../../../domain/products/item-type.policy.js';
import type { Product } from '../../../../domain/products/product.entity.js';
import { type IProductRepository, PRODUCT_REPOSITORY } from '../../ports/product.repository.interface.js';
import { ProductAdder } from '../../services/product.adder.js';
import { ProductPlacer } from '../../services/product.placer.js';
import { AddProductConditionCommand } from './add-product-condition.command.js';

@CommandHandler(AddProductConditionCommand)
export class AddProductConditionHandler implements ICommandHandler<AddProductConditionCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(PRODUCT_REPOSITORY) private readonly products: IProductRepository,
    private readonly conditions: ConditionsFacade,
    private readonly placer: ProductPlacer,
    private readonly adder: ProductAdder,
  ) {}

  execute({ productId, condition, editor }: AddProductConditionCommand): Promise<number> {
    const { itemType, conditionNodeIds, sellingPriceVnd, importPriceVnd, imageUrl, sheet } = condition;
    return this.unitOfWork.run(async (transaction) => {
      await this.placer.lock(transaction);
      const [base] = await this.products.lock([productId], transaction);
      if (!base) throw new NotFoundError('The product was not found.');
      base.assertOfShop();
      const modelFamilyId = await this.familyOf(base, transaction);
      const place = await this.placer.place(
        { modelFamilyId, itemType, conditionNodeIds },
        base.identity,
        null,
        transaction,
      );
      const { identity, props } = base;
      return this.adder.add(
        {
          sheet: {
            ...sheet,
            ...identity,
            sku: condition.sku ?? (await this.freeSku(props.sku, itemType, transaction)),
            imageUrl: imageUrl ?? props.imageUrl,
            images: imageUrl ? sheet.images : props.images,
            isFeatured: false,
          },
          place,
          sellingPriceVnd,
          importPriceVnd,
          isArchived: true,
          salesChannel: props.salesChannel,
        },
        editor,
        transaction,
      );
    });
  }

  /** An older product gets its place in the catalog first. */
  private async familyOf(base: Product, transaction: ITransaction): Promise<number> {
    if (base.props.modelFamilyId !== null) return base.props.modelFamilyId;
    const place = await this.placer.place({}, base.identity, base, transaction);
    base.sortInto(place);
    await this.products.save(base, transaction);
    await this.placer.remember(base, transaction);
    return place.modelFamilyId;
  }

  private async freeSku(sku: string, itemType: ItemType, transaction: ITransaction): Promise<string> {
    const type = await this.conditions.findUsableType(itemType, { current: itemType, transaction });
    const prefix = `${sku}-${type?.skuSuffix ?? itemType.toUpperCase().slice(0, 4)}`;
    for (let number = 1; ; number += 1) {
      const candidate = `${prefix}${number}`;
      if ((await this.products.findIdBySku(candidate, transaction)) === null) return candidate;
    }
  }
}
