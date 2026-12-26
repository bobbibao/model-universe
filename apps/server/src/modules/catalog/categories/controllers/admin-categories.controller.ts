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
import { idSchema } from '#platform/http/request.schema.js';
import { CategoriesService } from '../services/categories.service.js';
import {
  adminCategoriesResponseSchema,
  type AdminCategoryDto,
  adminCategoryResponseSchema,
  type ListedAdminCategoryDto,
  type SaveCategoryDto,
  saveCategorySchema,
} from '../dto/category.dto.js';

@ApiTags('categories')
@Controller({ path: 'admin/categories', version: '1' })
export class AdminCategoriesController {
  constructor(private readonly categories: CategoriesService) {}

  @Get()
  @RequirePermission('products:read')
  @ApiOperation({ summary: 'Every category with the number of its products, archived ones included' })
  @ApiOkResponse({ standardSchema: adminCategoriesResponseSchema })
  list(): Promise<ListedAdminCategoryDto[]> {
    return this.categories.listForAdmin();
  }

  @Post()
  @RequirePermission('products:manage')
  @Idempotent({ required: true })
  @ApiHeader({ name: 'idempotency-key', required: true })
  @ApiOperation({ summary: 'Add a category' })
  @ApiCreatedResponse({ standardSchema: adminCategoryResponseSchema })
  create(@Body({ schema: saveCategorySchema }) category: SaveCategoryDto): Promise<AdminCategoryDto> {
    return this.categories.create(category);
  }

  @Put(':categoryId')
  @RequirePermission('products:manage')
  @ApiOperation({ summary: 'Rename a category' })
  @ApiOkResponse({ standardSchema: adminCategoryResponseSchema })
  update(
    @Param('categoryId', { schema: idSchema }) id: number,
    @Body({ schema: saveCategorySchema }) category: SaveCategoryDto,
  ): Promise<AdminCategoryDto> {
    return this.categories.update(id, category);
  }

  @Delete(':categoryId')
  @HttpCode(204)
  @RequirePermission('products:manage')
  @ApiOperation({ summary: 'Delete a category without products' })
  @ApiNoContentResponse()
  remove(@Param('categoryId', { schema: idSchema }) id: number): Promise<void> {
    return this.categories.remove(id);
  }
}
