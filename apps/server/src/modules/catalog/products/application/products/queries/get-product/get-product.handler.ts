import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { NotFoundError } from '#common/domain/errors.js';
import { ConditionsFacade } from '../../../../../conditions/index.js';
import type { Product } from '../../../../domain/products/product.entity.js';
import { type IProductRecords, PRODUCT_RECORDS } from '../../ports/product-records.interface.js';
import { type IProductReader, PRODUCT_READER } from '../../ports/product.reader.interface.js';
import { type IProductRepository, PRODUCT_REPOSITORY } from '../../ports/product.repository.interface.js';
import type { IProductSiblingView, IProductView } from '../product.view.js';
import { GetProductQuery } from './get-product.query.js';

@QueryHandler(GetProductQuery)
export class GetProductHandler implements IQueryHandler<GetProductQuery> {
  constructor(
    @Inject(PRODUCT_REPOSITORY) private readonly products: IProductRepository,
    @Inject(PRODUCT_READER) private readonly reader: IProductReader,
    @Inject(PRODUCT_RECORDS) private readonly records: IProductRecords,
    private readonly conditions: ConditionsFacade,
  ) {}

  async execute({ productId }: GetProductQuery): Promise<IProductView> {
    const product = await this.products.find(productId);
    if (!product) throw new NotFoundError('The product was not found.');
    const { props } = product;
    const nodes = await this.conditions.nodes();
    const labelsOf = (nodeIds: readonly number[]) => this.conditions.labelsOf(nodeIds, nodes);
    const toSibling = ({ props: sibling }: Product): IProductSiblingView => ({
      id: sibling.id,
      sku: sibling.sku,
      name: sibling.name,
      itemType: sibling.itemType,
      conditionNodeIds: sibling.conditionNodeIds,
      conditionLabels: labelsOf(sibling.conditionNodeIds),
      sellingPriceVnd: sibling.sellingPriceVnd,
      listPriceVnd: sibling.listPriceVnd,
      buybackPriceVnd: sibling.buybackPriceVnd,
      importPriceVnd: sibling.importPriceVnd,
      stock: sibling.stock,
      imageUrl: sibling.imageUrl,
      isArchived: sibling.isArchived,
      inventoryStatus: sibling.inventoryStatus,
    });
    return {
      ...props,
      ...(await this.reader.findExtras(productId)),
      conditionLabels: labelsOf(props.conditionNodeIds),
      isIdentityLocked:
        props.combinationKey !== null && (props.stock > 0 || (await this.records.hasHistory(productId))),
      products: (await this.reader.listOfModel(product)).map(toSibling),
    };
  }
}
