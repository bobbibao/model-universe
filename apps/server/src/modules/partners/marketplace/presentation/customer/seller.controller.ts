import { Controller, Get, Param } from '@nestjs/common';
import { QueryBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '#platform/auth/access.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import { GetSellerQuery, type ISellerView } from '../../application/partners/queries/get-seller/get-seller.query.js';
import { sellerResponseSchema } from '../dto/partner.dto.js';

@ApiTags('marketplace')
@Public()
@Controller({ path: 'sellers', version: '1' })
export class SellerController {
  constructor(private readonly queryBus: QueryBus) {}

  @Get(':partnerId')
  @ApiOperation({ summary: 'A seller whose identity and payout account the shop checked; any other is a 404' })
  @ApiOkResponse({ standardSchema: sellerResponseSchema })
  get(@Param('partnerId', { schema: idSchema }) partnerId: number): Promise<ISellerView> {
    return this.queryBus.execute(new GetSellerQuery(partnerId));
  }
}
