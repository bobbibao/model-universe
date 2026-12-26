import { Controller, Get, Header, Param } from '@nestjs/common';
import { QueryBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SignedIn } from '#platform/auth/access.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import {
  GetValuationQuery,
  type IValuation,
} from '../../application/valuation/queries/get-valuation/get-valuation.query.js';
import { valuationResponseSchema } from '../dto/trade-in.dto.js';

@ApiTags('trade-in')
@SignedIn()
@Controller({ path: 'valuation', version: '1' })
export class ValuationController {
  constructor(private readonly queryBus: QueryBus) {}

  /** The price of buyback is for signed-in people only, so no cache may keep it. */
  @Get(':productId')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'What the shop pays for a product, and lends on it' })
  @ApiOkResponse({ standardSchema: valuationResponseSchema })
  get(@Param('productId', { schema: idSchema }) productId: number): Promise<IValuation> {
    return this.queryBus.execute(new GetValuationQuery(productId));
  }
}
