import { Body, Controller, Get, Header, HttpCode, Param, Post, Put, Query, Redirect } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { Idempotent } from '@nestjs/idempotency';
import { ApiFoundResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import { SavePhotoTextCommand } from '../../application/media/commands/save-photo-text/save-photo-text.command.js';
import { FindPhotoPlaceQuery } from '../../application/media/queries/find-photo-place/find-photo-place.query.js';
import {
  GetPhotoTextQuery,
  type IPhotoTextView,
} from '../../application/media/queries/get-photo-text/get-photo-text.query.js';
import { GetPostedPhotoQuery } from '../../application/media/queries/get-posted-photo/get-posted-photo.query.js';
import type { IPoint } from '../../domain/media/photo-text.js';
import {
  type FindPhotoPlaceDto,
  findPhotoPlaceSchema,
  photoTextResponseSchema,
  placeResponseSchema,
  type PostedPhotoDto,
  postedPhotoSchema,
  type SavePhotoTextDto,
  savePhotoTextSchema,
} from '../dto/photo-text.dto.js';

/** The price or the note a product carries on its photos in posts and ads. */
@ApiTags('marketing')
@RequirePermission('marketing:manage')
@Controller({ path: 'admin/marketing/products/:productId', version: '1' })
export class AdminPhotoTextController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get('photo-text')
  @ApiOperation({ summary: 'The text for the photos of a product, and where it is on each' })
  @ApiOkResponse({ standardSchema: photoTextResponseSchema })
  get(@Param('productId', { schema: idSchema }) productId: number): Promise<IPhotoTextView> {
    return this.queryBus.execute(new GetPhotoTextQuery(productId));
  }

  @Put('photo-text')
  @Idempotent({ required: true })
  @ApiOperation({ summary: 'Change it; what was posted before stays as it is' })
  @ApiOkResponse({ standardSchema: photoTextResponseSchema })
  async save(
    @Param('productId', { schema: idSchema }) productId: number,
    @Body({ schema: savePhotoTextSchema }) photoText: SavePhotoTextDto,
  ): Promise<IPhotoTextView> {
    await this.commandBus.execute(new SavePhotoTextCommand(productId, photoText));
    return this.get(productId);
  }

  @Post('photo-text/place')
  @HttpCode(200)
  @ApiOperation({ summary: 'Where a text would go by itself on one photo; saves nothing' })
  @ApiOkResponse({ standardSchema: placeResponseSchema })
  findPlace(
    @Param('productId', { schema: idSchema }) productId: number,
    @Body({ schema: findPhotoPlaceSchema }) { photoUrl, ...text }: FindPhotoPlaceDto,
  ): Promise<IPoint> {
    return this.queryBus.execute(new FindPhotoPlaceQuery(productId, photoUrl, text));
  }

  @Get('posted-photo')
  @Redirect()
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'A photo as a post shows it: sends the browser to the photo with the saved text on it' })
  @ApiFoundResponse()
  async postedPhoto(
    @Param('productId', { schema: idSchema }) productId: number,
    @Query({ schema: postedPhotoSchema }) { photoUrl }: PostedPhotoDto,
  ): Promise<{ readonly url: string }> {
    return { url: await this.queryBus.execute(new GetPostedPhotoQuery(productId, photoUrl)) };
  }
}
