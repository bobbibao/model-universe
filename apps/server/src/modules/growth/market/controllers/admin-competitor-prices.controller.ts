import { Body, Controller, Get, Header, HttpCode, Param, Post, Query } from '@nestjs/common';
import { Idempotent } from '@nestjs/idempotency';
import { ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import type { IPage } from '#common/application/page.interface.js';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import {
  type AddedPriceDto,
  addedPriceResponseSchema,
  type AddPriceDto,
  addPriceSchema,
  type CompetitorPriceDto,
  importedPricesResponseSchema,
  type ImportPricesDto,
  importPricesSchema,
  type ListPricesDto,
  listPricesSchema,
  pricePageResponseSchema,
} from '../dto/competitor-price.dto.js';
import { CompetitorPricesService } from '../services/competitor-prices.service.js';
import { type RemovedDto, removedResponseSchema } from '../dto/competitor.dto.js';
import { PRICE_FILE_TEMPLATE } from '../services/price-file.js';

@ApiTags('market')
@RequirePermission('market:manage')
@Controller({ path: 'admin/market/prices', version: '1' })
export class AdminCompetitorPricesController {
  constructor(private readonly prices: CompetitorPricesService) {}

  @Get()
  @RequirePermission('market:read')
  @ApiOperation({ summary: 'What competitors asked, the latest first, beside our own product' })
  @ApiOkResponse({ standardSchema: pricePageResponseSchema })
  list(
    @Query({ schema: listPricesSchema }) { competitorId, ...page }: ListPricesDto,
  ): Promise<IPage<CompetitorPriceDto>> {
    return this.prices.list(competitorId, page);
  }

  @Get('template')
  @RequirePermission('market:read')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="gia-doi-thu-mau.csv"')
  @ApiOperation({ summary: 'An example of the file to import prices of competitors with' })
  @ApiProduces('text/csv')
  @ApiOkResponse({ schema: { type: 'string' } })
  template(): string {
    return PRICE_FILE_TEMPLATE;
  }

  @Post()
  @Idempotent({ required: true })
  @ApiOperation({ summary: 'Add a price somebody saw' })
  @ApiCreatedResponse({ standardSchema: addedPriceResponseSchema })
  add(@Body({ schema: addPriceSchema }) price: AddPriceDto): Promise<AddedPriceDto> {
    return this.prices.add(price);
  }

  @Post('import')
  @Idempotent({ required: true })
  @ApiOperation({
    summary: 'Add the prices of a file like the template: every row, or none and what is wrong with each',
  })
  @ApiCreatedResponse({ standardSchema: importedPricesResponseSchema })
  async import(@Body({ schema: importPricesSchema }) { csv }: ImportPricesDto): Promise<{ imported: number }> {
    return { imported: await this.prices.import(csv) };
  }

  @Post(':priceId/remove')
  @HttpCode(200)
  @Idempotent({ required: true })
  @ApiOperation({ summary: 'Delete a price' })
  @ApiOkResponse({ standardSchema: removedResponseSchema })
  async remove(@Param('priceId', { schema: idSchema }) id: number): Promise<RemovedDto> {
    await this.prices.remove(id);
    return { removed: true };
  }
}
