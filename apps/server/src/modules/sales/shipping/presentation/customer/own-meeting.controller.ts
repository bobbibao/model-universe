import { Body, Controller, HttpCode, Param, Post } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { ApiNoContentResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SignedIn } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import { RequestMeetingChangeCommand } from '../../application/meetings/commands/request-meeting-change/request-meeting-change.command.js';
import { type MeetingWishDto, meetingWishSchema } from '../dto/meeting.dto.js';

@ApiTags('shipping')
@SignedIn()
@Controller({ path: 'orders/:orderId/meeting-change', version: '1' })
export class OwnMeetingController {
  constructor(private readonly commandBus: CommandBus) {}

  @Post()
  @HttpCode(204)
  @ApiOperation({ summary: 'Ask the shop for another time to collect my order' })
  @ApiNoContentResponse()
  requestChange(
    @Param('orderId', { schema: idSchema }) orderId: number,
    @Body({ schema: meetingWishSchema }) wish: MeetingWishDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<void> {
    return this.commandBus.execute(new RequestMeetingChangeCommand(orderId, userId, wish));
  }
}
