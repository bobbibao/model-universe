import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { Public } from '#platform/auth/access.decorator.js';
import {
  type ListShopPartsDto,
  listShopPartsSchema,
  type PartSuggestionsDto,
  partSuggestionsResponseSchema,
  type ShopPartDto,
  type ShopPartFiltersDto,
  shopPartFiltersResponseSchema,
  type ShopPartPageDto,
  shopPartPageResponseSchema,
  shopPartResponseSchema,
  suggestPartsSchema,
} from '../dto/part-shop.dto.js';
import { PartsShopService } from '../services/parts-shop.service.js';

/** The slug, or the id that lines of a bag and of orders know. */
const keySchema = z
  .string()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
  .max(300);

@ApiTags('parts')
@Public()
@Controller({ path: 'parts', version: '1' })
export class PartsController {
  constructor(private readonly parts: PartsShopService) {}

  @Get()
  @ApiOperation({ summary: 'Loose parts on sale; found by name, SKU, category or any name of a model they fit' })
  @ApiOkResponse({ standardSchema: shopPartPageResponseSchema })
  list(@Query({ schema: listShopPartsSchema }) query: ListShopPartsDto): Promise<ShopPartPageDto> {
    return this.parts.list(query);
  }

  @Get('filters')
  @ApiOperation({ summary: 'What the list of parts can be narrowed by' })
  @ApiOkResponse({ standardSchema: shopPartFiltersResponseSchema })
  filters(): Promise<ShopPartFiltersDto> {
    return this.parts.filters();
  }

  @Get('suggestions')
  @ApiOperation({ summary: 'Parts, models and categories while somebody types' })
  @ApiOkResponse({ standardSchema: partSuggestionsResponseSchema })
  suggest(@Query({ schema: suggestPartsSchema }) { q }: { readonly q: string }): Promise<PartSuggestionsDto> {
    return this.parts.suggest(q);
  }

  @Get(':key')
  @ApiOperation({ summary: 'One part on sale with the models it fits' })
  @ApiOkResponse({ standardSchema: shopPartResponseSchema })
  get(@Param('key', { schema: keySchema }) key: string): Promise<ShopPartDto> {
    return this.parts.get(key);
  }
}
