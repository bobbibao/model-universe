import { Body, Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common';
import { ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SignedIn } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import {
  type AddWishlistItemDto,
  addWishlistItemSchema,
  type WishlistDto,
  type WishlistItemDto,
  wishlistItemResponseSchema,
  wishlistResponseSchema,
} from '../dto/wishlist.dto.js';
import { WishlistService } from '../services/wishlist.service.js';

/** The wishlist of the signed-in customer; an item of somebody else is a 404. */
@ApiTags('wishlist')
@SignedIn()
@Controller({ path: 'wishlist', version: '1' })
export class WishlistController {
  constructor(private readonly wishlist: WishlistService) {}

  @Get()
  @ApiOperation({ summary: 'The products the customer keeps an eye on, the latest first' })
  @ApiOkResponse({ standardSchema: wishlistResponseSchema })
  list(@CurrentActor() { userId }: IActor): Promise<WishlistDto> {
    return this.wishlist.list(userId);
  }

  @Post()
  @HttpCode(200)
  @ApiOperation({ summary: 'Add a product; one that is there already stays as it is' })
  @ApiOkResponse({ standardSchema: wishlistItemResponseSchema })
  add(
    @Body({ schema: addWishlistItemSchema }) { productId }: AddWishlistItemDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<WishlistItemDto> {
    return this.wishlist.add(userId, productId);
  }

  @Delete(':itemId')
  @HttpCode(204)
  @ApiOperation({ summary: 'Take a product off the list' })
  @ApiNoContentResponse()
  remove(@Param('itemId', { schema: idSchema }) itemId: number, @CurrentActor() { userId }: IActor): Promise<void> {
    return this.wishlist.remove(userId, itemId);
  }
}
