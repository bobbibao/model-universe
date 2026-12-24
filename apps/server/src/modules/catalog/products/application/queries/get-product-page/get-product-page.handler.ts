import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { NotFoundError } from '#common/domain/errors.js';
import { type IProductCatalog, PRODUCT_CATALOG } from '../../ports/product.catalog.interface.js';
import { ProductCards } from '../../services/product-cards.js';
import type { IProductPageView, IProductUnitView } from '../product-card.view.js';
import { GetProductPageQuery } from './get-product-page.query.js';

@QueryHandler(GetProductPageQuery)
export class GetProductPageHandler implements IQueryHandler<GetProductPageQuery> {
  constructor(
    @Inject(PRODUCT_CATALOG) private readonly catalog: IProductCatalog,
    private readonly cards: ProductCards,
  ) {}

  async execute({ key }: GetProductPageQuery): Promise<IProductPageView> {
    const product = await this.catalog.find(key);
    if (!product) throw new NotFoundError('The product was not found.');
    const ofModel = await this.catalog.listOfModel(product);
    const [cards, galleries] = await Promise.all([
      this.cards.of(ofModel),
      this.catalog.galleriesOf(ofModel.map(({ id }) => id)),
    ]);
    const cardById = new Map(cards.map((card) => [card.id, card]));
    const products = ofModel.flatMap((unit): IProductUnitView[] => {
      const card = cardById.get(unit.id);
      if (!card) return [];
      const { sku, conditionNote, boxCondition, includedAccessories, missingAccessories, defects } = unit;
      return [
        {
          ...card,
          ...{ sku, conditionNote, boxCondition, includedAccessories, missingAccessories, defects },
          images: galleries.get(unit.id) ?? [],
          isHoldable: unit.partnerId === null && unit.ownershipVerifiedAt !== null,
        },
      ];
    });
    const selected = products.find(({ id }) => id === product.id);
    // Taken off sale between the two reads.
    if (!selected) throw new NotFoundError('The product was not found.');
    const { description, descriptionEn, descriptionVi, weight, dimensions } = product;
    return { ...selected, description, descriptionEn, descriptionVi, weight, dimensions, products };
  }
}
