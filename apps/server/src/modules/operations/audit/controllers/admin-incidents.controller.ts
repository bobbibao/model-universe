import { Body, Controller, Get, Param, Put, Query } from '@nestjs/common';
import { Idempotent } from '@nestjs/idempotency';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { IPage } from '#common/application/page.interface.js';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import {
  type ChangeIncidentStatusDto,
  changeIncidentStatusSchema,
  type IncidentDto,
  type IncidentGroupDto,
  incidentGroupPageResponseSchema,
  incidentGroupResponseSchema,
  incidentPageResponseSchema,
  type ListIncidentsDto,
  listIncidentsSchema,
  type PageQueryDto,
  pageQuerySchema,
} from '../dto/incident.dto.js';
import { IncidentsService } from '../services/incidents.service.js';

@ApiTags('audit')
@Controller({ path: 'admin/incidents', version: '1' })
export class AdminIncidentsController {
  constructor(private readonly incidents: IncidentsService) {}

  @Get()
  @RequirePermission('audit:read')
  @ApiOperation({
    summary: 'Technical errors people ran into on the site, one row per kind; `reference` finds a quoted one',
  })
  @ApiOkResponse({ standardSchema: incidentGroupPageResponseSchema })
  list(@Query({ schema: listIncidentsSchema }) filter: ListIncidentsDto): Promise<IPage<IncidentGroupDto>> {
    return this.incidents.list(filter);
  }

  @Get(':incidentGroupId/cases')
  @RequirePermission('audit:read')
  @ApiOperation({ summary: 'Every case of one kind of technical error, the latest first' })
  @ApiOkResponse({ standardSchema: incidentPageResponseSchema })
  listCases(
    @Param('incidentGroupId', { schema: idSchema }) groupId: number,
    @Query({ schema: pageQuerySchema }) page: PageQueryDto,
  ): Promise<IPage<IncidentDto>> {
    return this.incidents.listCases(groupId, page);
  }

  @Put(':incidentGroupId/status')
  @RequirePermission('audit:manage')
  @Idempotent({ required: true })
  @ApiOperation({ summary: 'Resolve, ignore or reopen a kind of failure' })
  @ApiOkResponse({ standardSchema: incidentGroupResponseSchema })
  changeStatus(
    @Param('incidentGroupId', { schema: idSchema }) groupId: number,
    @Body({ schema: changeIncidentStatusSchema }) { status }: ChangeIncidentStatusDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<IncidentGroupDto> {
    return this.incidents.changeStatus(groupId, status, userId);
  }
}
