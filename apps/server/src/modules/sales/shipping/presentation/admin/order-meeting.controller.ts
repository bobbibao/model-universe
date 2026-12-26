import { Body, Controller, HttpCode, Param, Post } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { ApiNoContentResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import { ConfirmMeetingCommand } from '../../application/meetings/commands/confirm-meeting/confirm-meeting.command.js';
import { HandOverOrderCommand } from '../../application/shipments/commands/hand-over-order/hand-over-order.command.js';
import { ReportMissedMeetingCommand } from '../../application/meetings/commands/report-missed-meeting/report-missed-meeting.command.js';
import {
  type ConfirmMeetingDto,
  confirmMeetingSchema,
  type HandOverDto,
  handOverSchema,
  type MissedMeetingDto,
  missedMeetingSchema,
} from '../dto/meeting.dto.js';

/** Orders the customer collects at the shop. The order itself shows the visit. */
@ApiTags('shipping')
@Controller({ path: 'admin/orders/:orderId', version: '1' })
export class OrderMeetingController {
  constructor(private readonly commandBus: CommandBus) {}

  @Post('meeting/confirm')
  @HttpCode(204)
  @RequirePermission('shipping:process')
  @ApiOperation({ summary: 'Agree on when and where the customer collects an order' })
  @ApiNoContentResponse()
  confirm(
    @Param('orderId', { schema: idSchema }) orderId: number,
    @Body({ schema: confirmMeetingSchema }) { address, at }: ConfirmMeetingDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<void> {
    return this.commandBus.execute(new ConfirmMeetingCommand(orderId, address, new Date(at), userId));
  }

  @Post('meeting/not-held')
  @HttpCode(204)
  @RequirePermission('shipping:process')
  @ApiOperation({ summary: 'Write down that the customer did not collect the order' })
  @ApiNoContentResponse()
  reportMissed(
    @Param('orderId', { schema: idSchema }) orderId: number,
    @Body({ schema: missedMeetingSchema }) { reason }: MissedMeetingDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<void> {
    return this.commandBus.execute(new ReportMissedMeetingCommand(orderId, reason, userId));
  }

  @Post('handover')
  @HttpCode(204)
  @RequirePermission('shipping:process')
  @ApiOperation({ summary: 'Hand the goods over for the code of the customer and the rest of the money' })
  @ApiNoContentResponse()
  handOver(
    @Param('orderId', { schema: idSchema }) orderId: number,
    @Body({ schema: handOverSchema }) handover: HandOverDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<void> {
    return this.commandBus.execute(new HandOverOrderCommand(orderId, handover, userId));
  }
}
