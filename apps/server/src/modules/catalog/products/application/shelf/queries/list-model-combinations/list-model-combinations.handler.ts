import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import {
  type IPricedCombination,
  type IProductCatalog,
  PRODUCT_CATALOG,
} from '../../../search/ports/product.catalog.interface.js';
import { ListModelCombinationsQuery } from './list-model-combinations.query.js';

@QueryHandler(ListModelCombinationsQuery)
export class ListModelCombinationsHandler implements IQueryHandler<ListModelCombinationsQuery> {
  constructor(@Inject(PRODUCT_CATALOG) private readonly catalog: IProductCatalog) {}

  execute({ modelFamilyId }: ListModelCombinationsQuery): Promise<IPricedCombination[]> {
    return this.catalog.listCombinations(modelFamilyId);
  }
}
