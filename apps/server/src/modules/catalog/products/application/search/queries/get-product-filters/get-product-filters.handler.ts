import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { type IFilterChoices, type IProductCatalog, PRODUCT_CATALOG } from '../../ports/product.catalog.interface.js';
import { GetProductFiltersQuery } from './get-product-filters.query.js';

/** 100 of "1/100"; a scale without a number comes last. */
const sizeOf = (scale: string): number => Number(scale.split('/')[1]) || Number.MAX_SAFE_INTEGER;

@QueryHandler(GetProductFiltersQuery)
export class GetProductFiltersHandler implements IQueryHandler<GetProductFiltersQuery> {
  constructor(@Inject(PRODUCT_CATALOG) private readonly catalog: IProductCatalog) {}

  async execute(): Promise<IFilterChoices> {
    const choices = await this.catalog.choices();
    // The largest models first: 1/60, 1/72, 1/100, 1/144.
    return { ...choices, scales: choices.scales.toSorted((a, b) => sizeOf(a) - sizeOf(b) || a.localeCompare(b)) };
  }
}
