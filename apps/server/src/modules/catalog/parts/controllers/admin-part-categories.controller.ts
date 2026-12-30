import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import { Idempotent } from '@nestjs/idempotency';
import {
  ApiCreatedResponse,
  ApiHeader,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import {
  type ListedPartCategoryDto,
  listedPartCategoriesResponseSchema,
  type OrderPartCategoriesDto,
  orderPartCategoriesSchema,
  type PartCategoryDto,
  partCategoryResponseSchema,
  type SavePartCategoryDto,
  savePartCategorySchema,
} from '../dto/part-category.dto.js';
import { PartCategoriesService } from '../services/part-categories.service.js';

@ApiTags('parts')
@Controller({ path: 'admin/part-categories', version: '1' })
export class AdminPartCategoriesController {
  constructor(private readonly categories: PartCategoriesService) {}

  @Get()
  @RequirePermission('parts:read')
  @ApiOperation({ summary: 'The tree of categories of parts, hidden ones included, with the number of parts in each' })
  @ApiOkResponse({ standardSchema: listedPartCategoriesResponseSchema })
  list(): Promise<ListedPartCategoryDto[]> {
    return this.categories.listCounted('staff');
  }

  @Post()
  @RequirePermission('parts:manage')
  @Idempotent({ required: true })
  @ApiHeader({ name: 'idempotency-key', required: true })
  @ApiOperation({ summary: 'Add a category of parts, at the top or below another one' })
  @ApiCreatedResponse({ standardSchema: partCategoryResponseSchema })
  create(
    @Body({ schema: savePartCategorySchema }) category: SavePartCategoryDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<PartCategoryDto> {
    return this.categories.create(category, userId);
  }

  @Put('order')
  @HttpCode(204)
  @RequirePermission('parts:manage')
  @ApiOperation({ summary: 'Sort the categories of one parent' })
  @ApiNoContentResponse()
  reorder(@Body({ schema: orderPartCategoriesSchema }) order: OrderPartCategoriesDto): Promise<void> {
    return this.categories.reorder(order);
  }

  @Put(':categoryId')
  @RequirePermission('parts:manage')
  @ApiOperation({ summary: 'Rename, move, hide or show a category of parts' })
  @ApiOkResponse({ standardSchema: partCategoryResponseSchema })
  update(
    @Param('categoryId', { schema: idSchema }) id: number,
    @Body({ schema: savePartCategorySchema }) category: SavePartCategoryDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<PartCategoryDto> {
    return this.categories.update(id, category, userId);
  }

  @Delete(':categoryId')
  @HttpCode(204)
  @RequirePermission('parts:manage')
  @ApiOperation({ summary: 'Delete a category of parts that nothing uses' })
  @ApiNoContentResponse()
  remove(@Param('categoryId', { schema: idSchema }) id: number, @CurrentActor() { userId }: IActor): Promise<void> {
    return this.categories.remove(id, userId);
  }
}
