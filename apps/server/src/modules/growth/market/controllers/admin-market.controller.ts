import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import {
  type MarketEventDto,
  marketEventsResponseSchema,
  type MarketSourceDto,
  marketSourcesResponseSchema,
} from '../dto/market.dto.js';
import { MarketService } from '../services/market.service.js';

@ApiTags('market')
@RequirePermission('market:manage')
@Controller({ path: 'admin/market', version: '1' })
export class AdminMarketController {
  constructor(private readonly market: MarketService) {}

  @Get('events')
  @ApiOperation({ summary: 'The seasons people buy presents for that are not over, the soonest first' })
  @ApiOkResponse({ standardSchema: marketEventsResponseSchema })
  listEvents(): Promise<MarketEventDto[]> {
    return this.market.listEvents();
  }

  @Get('sources')
  @ApiOperation({ summary: 'How the last run of each collector went' })
  @ApiOkResponse({ standardSchema: marketSourcesResponseSchema })
  listSources(): Promise<MarketSourceDto[]> {
    return this.market.listSources();
  }
}
