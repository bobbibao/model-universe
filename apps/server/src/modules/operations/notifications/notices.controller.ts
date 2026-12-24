import { Controller, Get, Param, Put, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { IPage } from '#common/application/page.interface.js';
import { SignedIn } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import { InboxService } from './inbox.service.js';
import {
  type CustomerNoticeDto,
  customerNoticePageResponseSchema,
  customerNoticeResponseSchema,
  type PageQueryDto,
  pageQuerySchema,
} from './notification.dto.js';

/** The inbox of the customer; a notice of someone else is a 404. */
@ApiTags('notifications')
@SignedIn()
@Controller({ path: 'notifications', version: '1' })
export class NoticesController {
  constructor(private readonly inbox: InboxService) {}

  @Get()
  @ApiOperation({ summary: 'What the shop told this customer, the latest first' })
  @ApiOkResponse({ standardSchema: customerNoticePageResponseSchema })
  list(
    @Query({ schema: pageQuerySchema }) page: PageQueryDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<IPage<CustomerNoticeDto>> {
    return this.inbox.listOfCustomer(userId, page);
  }

  @Put(':noticeId/read')
  @ApiOperation({ summary: 'The customer read it' })
  @ApiOkResponse({ standardSchema: customerNoticeResponseSchema })
  markRead(
    @Param('noticeId', { schema: idSchema }) noticeId: number,
    @CurrentActor() { userId }: IActor,
  ): Promise<CustomerNoticeDto> {
    return this.inbox.markRead(noticeId, userId);
  }
}
