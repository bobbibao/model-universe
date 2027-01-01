import { Controller, Get, Query } from '@nestjs/common';
import { QueryBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '#platform/auth/access.decorator.js';
import {
  type IGiftedProducts,
  ListGiftedProductsQuery,
} from '../../application/queries/list-gifted-products/list-gifted-products.query.js';
import {
  ListProductGiftsQuery,
  type ProductGift,
} from '../../application/queries/list-product-gifts/list-product-gifts.query.js';
import {
  type GiftedProductsDto,
  giftedProductsQuerySchema,
  giftedProductsResponseSchema,
  type ProductGiftsDto,
  productGiftsQuerySchema,
  productGiftsResponseSchema,
} from '../dto/gift.dto.js';

@ApiTags('gifts')
@Public()
@Controller({ path: 'gifts', version: '1' })
export class GiftsController {
  constructor(private readonly queryBus: QueryBus) {}

  @Get()
  @ApiOperation({ summary: 'The gifts that come with a product now, and from which order on' })
  @ApiOkResponse({ standardSchema: productGiftsResponseSchema })
  list(@Query({ schema: productGiftsQuerySchema }) { productId }: ProductGiftsDto): Promise<ProductGift[]> {
    return this.queryBus.execute(new ListProductGiftsQuery(productId));
  }

  @Get('products')
  @ApiOperation({ summary: 'Which of these products bring a gift on their own, for their cards' })
  @ApiOkResponse({ standardSchema: giftedProductsResponseSchema })
  listGifted(@Query({ schema: giftedProductsQuerySchema }) { ids }: GiftedProductsDto): Promise<IGiftedProducts> {
    return this.queryBus.execute(new ListGiftedProductsQuery(ids));
  }
}
