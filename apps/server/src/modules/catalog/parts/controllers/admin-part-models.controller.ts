import { Body, Controller, Get, Param, Post, Put, Query } from '@nestjs/common';
import { Idempotent } from '@nestjs/idempotency';
import { ApiCreatedResponse, ApiHeader, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import {
  type ListPartModelsDto,
  listPartModelsSchema,
  type ListShopModelsDto,
  listShopModelsSchema,
  type PartModelDto,
  type PartModelPageDto,
  partModelPageResponseSchema,
  partModelResponseSchema,
  type SavePartModelDto,
  savePartModelSchema,
  type ShopModelsDto,
  shopModelsResponseSchema,
} from '../dto/part-model.dto.js';
import { PartModelsService } from '../services/part-models.service.js';
import { ShopModelsService } from '../services/shop-models.service.js';

@ApiTags('parts')
@Controller({ path: 'admin/part-models', version: '1' })
export class AdminPartModelsController {
  constructor(
    private readonly models: PartModelsService,
    private readonly shopModels: ShopModelsService,
  ) {}

  @Get()
  @RequirePermission('parts:read')
  @ApiOperation({ summary: 'The models that parts fit, by name; found by any of their names' })
  @ApiOkResponse({ standardSchema: partModelPageResponseSchema })
  list(@Query({ schema: listPartModelsSchema }) query: ListPartModelsDto): Promise<PartModelPageDto> {
    return this.models.list(query);
  }

  @Get('of-shop')
  @RequirePermission('parts:read')
  @ApiOperation({
    summary: 'Models the shop sells or sold, one line each, to suggest for a part; not those of partners',
  })
  @ApiOkResponse({ standardSchema: shopModelsResponseSchema })
  listOfShop(@Query({ schema: listShopModelsSchema }) query: ListShopModelsDto): Promise<ShopModelsDto> {
    return this.shopModels.suggest(query);
  }

  @Post()
  @RequirePermission('parts:draft')
  @Idempotent({ required: true })
  @ApiHeader({ name: 'idempotency-key', required: true })
  @ApiOperation({ summary: 'Add a model that parts fit, also one the shop does not sell' })
  @ApiCreatedResponse({ standardSchema: partModelResponseSchema })
  create(
    @Body({ schema: savePartModelSchema }) model: SavePartModelDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<PartModelDto> {
    return this.models.create(model, userId);
  }

  @Put(':modelId')
  @RequirePermission('parts:manage')
  @ApiOperation({ summary: 'Correct, hide or show a model that parts fit' })
  @ApiOkResponse({ standardSchema: partModelResponseSchema })
  update(
    @Param('modelId', { schema: idSchema }) id: number,
    @Body({ schema: savePartModelSchema }) model: SavePartModelDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<PartModelDto> {
    return this.models.update(id, model, userId);
  }
}
