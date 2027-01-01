import { Controller, Get, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { IPage } from '#common/application/page.interface.js';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import {
  type AuditCheckDto,
  auditCheckResponseSchema,
  type AuditEventDto,
  auditEventPageResponseSchema,
  type ListAuditEventsDto,
  listAuditEventsSchema,
} from '../dto/audit-event.dto.js';
import { AuditEventsService } from '../services/audit-events.service.js';

@ApiTags('audit')
@RequirePermission('audit:read')
@Controller({ path: 'admin/audit', version: '1' })
export class AdminAuditEventsController {
  constructor(private readonly auditEvents: AuditEventsService) {}

  @Get('events')
  @ApiOperation({ summary: 'The audit log: who did what, the latest first' })
  @ApiOkResponse({ standardSchema: auditEventPageResponseSchema })
  list(@Query({ schema: listAuditEventsSchema }) filter: ListAuditEventsDto): Promise<IPage<AuditEventDto>> {
    return this.auditEvents.list(filter);
  }

  @Get('check')
  @ApiOperation({ summary: 'Whether somebody changed the audit log: the first entry whose hash does not match' })
  @ApiOkResponse({ standardSchema: auditCheckResponseSchema })
  check(): Promise<AuditCheckDto> {
    return this.auditEvents.check();
  }
}
