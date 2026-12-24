import { Controller, Get, HttpCode, Param, Put, Query } from '@nestjs/common';
import { ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SignedIn } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import { InboxService } from './inbox.service.js';
import {
  type CustomerNoticeDto,
  customerNoticePageResponseSchema,
  customerNoticeResponseSchema,
  type CustomerNoticePageDto,
  type ListNoticesDto,
  listNoticesSchema,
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
    @Query({ schema: listNoticesSchema }) query: ListNoticesDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<CustomerNoticePageDto> {
    return this.inbox.listOfCustomer(userId, query);
  }

  @Put('read')
  @HttpCode(204)
  @ApiOperation({ summary: 'The customer read everything' })
  @ApiNoContentResponse()
  markAllRead(@CurrentActor() { userId }: IActor): Promise<void> {
    return this.inbox.markAllRead(userId);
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
