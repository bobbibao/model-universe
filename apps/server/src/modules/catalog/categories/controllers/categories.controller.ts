import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '#platform/auth/access.decorator.js';
import { CategoriesService } from '../services/categories.service.js';
import { type PublicCategoryDto, publicCategoriesResponseSchema } from '../dto/category.dto.js';

@ApiTags('categories')
@Controller({ path: 'categories', version: '1' })
export class CategoriesController {
  constructor(private readonly categories: CategoriesService) {}

  @Get()
  @Public()
  @ApiOperation({ summary: 'The categories by name, with the number of products in each' })
  @ApiOkResponse({ standardSchema: publicCategoriesResponseSchema })
  list(): Promise<PublicCategoryDto[]> {
    return this.categories.listPublic();
  }
}
