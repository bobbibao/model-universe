import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  type MessageEvent,
  Param,
  Put,
  Query,
  Sse,
} from '@nestjs/common';
import { ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import type { Observable } from 'rxjs';
import { SignedIn } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import {
  type ICustomerNoticePage,
  type ICustomerNoticeView,
  InboxService,
} from '../../application/notices/inbox.service.js';
import { lastKnownId } from '../dto/last-known-id.js';
import { LiveNoticesService } from '../../application/notices/live-notices.service.js';
import { type INoticePreferencesView, PreferencesService } from '../../application/notices/preferences.service.js';
import {
  customerNoticePageResponseSchema,
  customerNoticeResponseSchema,
  type ListNoticesDto,
  listNoticesSchema,
  type LiveDto,
  liveNoticesResponseSchema,
  liveSchema,
  noticePreferencesResponseSchema,
  type PushSubscriptionDto,
  pushSubscriptionSchema,
  type RemovePushSubscriptionDto,
  removePushSubscriptionSchema,
  type SaveNoticePreferencesDto,
  saveNoticePreferencesSchema,
} from '../dto/notification.dto.js';

/** The inbox of the customer; a notice of someone else is a 404. */
@ApiTags('notifications')
@SignedIn()
@Controller({ path: 'notifications', version: '1' })
export class NoticesController {
  constructor(
    private readonly inbox: InboxService,
    private readonly live: LiveNoticesService,
    private readonly preferences: PreferencesService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'What the shop told this customer, the latest first' })
  @ApiOkResponse({ standardSchema: customerNoticePageResponseSchema })
  list(
    @Query({ schema: listNoticesSchema }) query: ListNoticesDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<ICustomerNoticePage> {
    return this.inbox.listOfCustomer(userId, query);
  }

  @Sse('stream')
  @ApiOperation({ summary: 'New notices as server-sent events, with the number of unread ones' })
  @ApiProduces('text/event-stream')
  @ApiOkResponse({ standardSchema: liveNoticesResponseSchema })
  stream(
    @Query({ schema: liveSchema }) { after }: LiveDto,
    @Headers('last-event-id') lastEventId: string | undefined,
    @CurrentActor() { userId }: IActor,
  ): Observable<MessageEvent> {
    let known = lastKnownId(lastEventId) ?? after;
    const read = async () => {
      const news = await this.inbox.readNews(userId, known);
      known = news.latestId;
      return news;
    };
    return this.live.stream({ inbox: userId, userId, read, positionOf: ({ latestId }) => latestId });
  }

  @Get('preferences')
  @ApiOperation({ summary: 'How this customer hears about each topic' })
  @ApiOkResponse({ standardSchema: noticePreferencesResponseSchema })
  getPreferences(@CurrentActor() { userId }: IActor): Promise<INoticePreferencesView> {
    return this.preferences.get(userId);
  }

  @Put('preferences')
  @ApiOperation({ summary: 'Change it; email and inbox of money and contracts stay on whatever is sent' })
  @ApiOkResponse({ standardSchema: noticePreferencesResponseSchema })
  savePreferences(
    @Body({ schema: saveNoticePreferencesSchema }) { topics }: SaveNoticePreferencesDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<INoticePreferencesView> {
    return this.preferences.save(userId, topics);
  }

  @Put('push-subscription')
  @HttpCode(204)
  @ApiOperation({ summary: 'This browser shows the notices of the account from now on' })
  @ApiNoContentResponse()
  subscribe(
    @Body({ schema: pushSubscriptionSchema }) { endpoint, keys }: PushSubscriptionDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<void> {
    return this.preferences.subscribe(userId, { endpoint, publicKey: keys.p256dh, authSecret: keys.auth });
  }

  @Delete('push-subscription')
  @HttpCode(204)
  @ApiOperation({ summary: 'This browser stops showing them' })
  @ApiNoContentResponse()
  unsubscribe(
    @Body({ schema: removePushSubscriptionSchema }) { endpoint }: RemovePushSubscriptionDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<void> {
    return this.preferences.unsubscribe(userId, endpoint);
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
  ): Promise<ICustomerNoticeView> {
    return this.inbox.markRead(noticeId, userId);
  }
}
