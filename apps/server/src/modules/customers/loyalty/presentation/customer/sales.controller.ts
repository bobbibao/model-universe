import { Controller, Get, Param } from '@nestjs/common';
import { QueryBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { Public } from '#platform/auth/access.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import { GetSaleEventQuery } from '../../application/sales/queries/get-sale-event/get-sale-event.query.js';
import { ListSaleEventsQuery } from '../../application/sales/queries/list-sale-events/list-sale-events.query.js';
import type { ISaleEventView } from '../../application/sales/queries/sale-event.view.js';
import { saleEventResponseSchema } from '../dto/sales/sale-campaign.dto.js';

@ApiTags('loyalty')
@Public()
@Controller({ path: 'sales', version: '1' })
export class SalesController {
  constructor(private readonly queryBus: QueryBus) {}

  @Get()
  @ApiOperation({ summary: 'The sales that run now' })
  @ApiOkResponse({ standardSchema: z.array(saleEventResponseSchema) })
  list(): Promise<ISaleEventView[]> {
    return this.queryBus.execute(new ListSaleEventsQuery());
  }

  @Get(':eventId')
  @ApiOperation({ summary: 'One sale: upcoming, running or ended' })
  @ApiOkResponse({ standardSchema: saleEventResponseSchema })
  get(@Param('eventId', { schema: idSchema }) id: number): Promise<ISaleEventView> {
    return this.queryBus.execute(new GetSaleEventQuery(id));
  }
}
