import { Controller, Get, Query } from '@nestjs/common';
import { QueryBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import type { IShelfStats } from '../../application/shelf/ports/product.shelf.interface.js';
import { GetShelfStatsQuery } from '../../application/shelf/queries/get-shelf-stats/get-shelf-stats.query.js';
import {
  type IShelfModelPage,
  ListShelfByModelQuery,
} from '../../application/shelf/queries/list-shelf-by-model/list-shelf-by-model.query.js';
import { type IShelfPage, ListShelfQuery } from '../../application/shelf/queries/list-shelf/list-shelf.query.js';
import {
  type ListShelfByModelDto,
  listShelfByModelSchema,
  type ListShelfDto,
  listShelfSchema,
  shelfByModelResponseSchema,
  shelfResponseSchema,
  shelfStatsResponseSchema,
} from '../dto/product-list.dto.js';

const filterOf = ({ q, categoryId, state, stock }: ListShelfByModelDto) => ({
  text: q,
  categoryId,
  states: state,
  stockLevels: stock,
});

@ApiTags('products')
@Controller({ path: 'admin/products', version: '1' })
@RequirePermission('products:read')
export class ProductShelfController {
  constructor(private readonly queryBus: QueryBus) {}

  @Get()
  @ApiOperation({ summary: 'Every product, hidden ones too, with a summary of all that match' })
  @ApiOkResponse({ standardSchema: shelfResponseSchema })
  list(@Query({ schema: listShelfSchema }) query: ListShelfDto): Promise<IShelfPage> {
    const { page, perPage, sort, direction } = query;
    return this.queryBus.execute(new ListShelfQuery(filterOf(query), { by: sort, direction }, { page, perPage }));
  }

  @Get('by-model')
  @ApiOperation({ summary: 'The same, the products of a model together; the pages count models' })
  @ApiOkResponse({ standardSchema: shelfByModelResponseSchema })
  listByModel(@Query({ schema: listShelfByModelSchema }) query: ListShelfByModelDto): Promise<IShelfModelPage> {
    const { page, perPage } = query;
    return this.queryBus.execute(new ListShelfByModelQuery(filterOf(query), { page, perPage }));
  }

  @Get('stats')
  @ApiOperation({ summary: "What the shop's own stock is worth, by brand and condition" })
  @ApiOkResponse({ standardSchema: shelfStatsResponseSchema })
  stats(): Promise<IShelfStats> {
    return this.queryBus.execute(new GetShelfStatsQuery());
  }
}
