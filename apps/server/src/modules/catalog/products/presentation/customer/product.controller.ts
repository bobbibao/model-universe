import { Controller, Get, Param, Query } from '@nestjs/common';
import { QueryBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { IPage } from '#common/application/page.interface.js';
import { Public } from '#platform/auth/access.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import type { IFilterChoices, IPricedCombination } from '../../application/search/ports/product.catalog.interface.js';
import { GetProductFiltersQuery } from '../../application/search/queries/get-product-filters/get-product-filters.query.js';
import { GetProductPageQuery } from '../../application/search/queries/get-product-page/get-product-page.query.js';
import { ListModelCombinationsQuery } from '../../application/shelf/queries/list-model-combinations/list-model-combinations.query.js';
import { ListProductsQuery } from '../../application/search/queries/list-products/list-products.query.js';
import {
  type IRelatedProductView,
  ListRelatedProductsQuery,
} from '../../application/search/queries/list-related-products/list-related-products.query.js';
import type { IProductCard, IProductPageView } from '../../application/search/queries/product-card.view.js';
import {
  combinationsResponseSchema,
  type ListProductsDto,
  listProductsSchema,
  productCardsResponseSchema,
  productFiltersResponseSchema,
  productKeySchema,
  productPageResponseSchema,
  relatedProductsResponseSchema,
} from '../dto/product-list.dto.js';

@ApiTags('products')
@Controller({ version: '1' })
@Public()
export class ProductController {
  constructor(private readonly queryBus: QueryBus) {}

  @Get('products')
  @ApiOperation({
    summary: 'What the shop sells; without a sort the best matches of a text, or the newest, come first',
  })
  @ApiOkResponse({ standardSchema: productCardsResponseSchema })
  list(@Query({ schema: listProductsSchema }) query: ListProductsDto): Promise<IPage<IProductCard>> {
    const { page, perPage, sort, q, category, brandName, scale, itemType, conditionType, conditionNodeId } = query;
    const { assemblyState, salesChannel, partnerId, minListPriceVnd, maxListPriceVnd, isInStock, isFeatured } = query;
    const search = {
      text: q,
      categorySlug: category,
      brandNames: brandName,
      scales: scale,
      itemTypes: itemType,
      conditionTypes: conditionType,
      conditionNodeIds: conditionNodeId,
      assemblyStates: assemblyState,
      ...{ salesChannel, partnerId, minListPriceVnd, maxListPriceVnd, isInStock, isFeatured },
    };
    return this.queryBus.execute(new ListProductsQuery(search, { page, perPage }, sort));
  }

  @Get('products/filters')
  @ApiOperation({ summary: 'The brands, scales and prices there are' })
  @ApiOkResponse({ standardSchema: productFiltersResponseSchema })
  filters(): Promise<IFilterChoices> {
    return this.queryBus.execute(new GetProductFiltersQuery());
  }

  @Get('products/:key')
  @ApiOperation({ summary: 'A product by id, UUID or slug, with the other conditions of its model' })
  @ApiOkResponse({ standardSchema: productPageResponseSchema })
  get(@Param('key', { schema: productKeySchema }) key: number | string): Promise<IProductPageView> {
    return this.queryBus.execute(new GetProductPageQuery(key));
  }

  @Get('products/:key/related')
  @ApiOperation({ summary: 'Up to 4 other models in stock that are like this one' })
  @ApiOkResponse({ standardSchema: relatedProductsResponseSchema })
  listRelated(@Param('key', { schema: productKeySchema }) key: number | string): Promise<IRelatedProductView[]> {
    return this.queryBus.execute(new ListRelatedProductsQuery(key));
  }

  @Get('model-families/:modelFamilyId/combinations')
  @ApiOperation({ summary: 'The conditions of a model with an approved price, for buyback and pawn' })
  @ApiOkResponse({ standardSchema: combinationsResponseSchema })
  listCombinations(@Param('modelFamilyId', { schema: idSchema }) modelFamilyId: number): Promise<IPricedCombination[]> {
    return this.queryBus.execute(new ListModelCombinationsQuery(modelFamilyId));
  }
}
