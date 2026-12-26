import { Body, Controller, Get, HttpCode, Post, Put } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import { RegisterWebhookCommand } from '../../application/shipments/commands/register-webhook/register-webhook.command.js';
import { SaveCartonCommand } from '../../application/settings/commands/save-carton/save-carton.command.js';
import { SaveOriginCommand } from '../../application/settings/commands/save-origin/save-origin.command.js';
import { SavePackingCommand } from '../../application/settings/commands/save-packing/save-packing.command.js';
import { SaveShowroomCommand } from '../../application/settings/commands/save-showroom/save-showroom.command.js';
import type { IStoredCarton } from '../../application/settings/ports/delivery-settings.interface.js';
import { GetDeliverySetupQuery } from '../../application/settings/queries/get-delivery-setup/get-delivery-setup.query.js';
import type { IShippingOrigin, IShowroom } from '../../domain/settings/delivery-setup.js';
import {
  cartonsResponseSchema,
  deliverySetupResponseSchema,
  originResponseSchema,
  packingResponseSchema,
  type SaveCartonDto,
  saveCartonSchema,
  type SaveOriginDto,
  saveOriginSchema,
  type SavePackingDto,
  savePackingSchema,
  type SaveShowroomDto,
  saveShowroomSchema,
  showroomResponseSchema,
  toDeliverySetupView,
  toPackingView,
} from '../dto/delivery-setup.dto.js';

@ApiTags('shipping')
@RequirePermission('shipping:manage')
@Controller({ path: 'admin/shipping', version: '1' })
export class DeliverySetupController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get('setup')
  @ApiOperation({ summary: 'The warehouse, the showroom, the packing rules and the cartons' })
  @ApiOkResponse({ standardSchema: deliverySetupResponseSchema })
  async setup() {
    return toDeliverySetupView(await this.queryBus.execute(new GetDeliverySetupQuery()));
  }

  @Put('origin')
  @ApiOperation({ summary: 'Choose the warehouse where carriers pick parcels up' })
  @ApiOkResponse({ standardSchema: originResponseSchema })
  saveOrigin(@Body({ schema: saveOriginSchema }) origin: SaveOriginDto): Promise<IShippingOrigin> {
    return this.commandBus.execute(new SaveOriginCommand(origin));
  }

  @Put('showroom')
  @ApiOperation({ summary: 'Describe where customers collect orders' })
  @ApiOkResponse({ standardSchema: showroomResponseSchema })
  saveShowroom(@Body({ schema: saveShowroomSchema }) showroom: SaveShowroomDto): Promise<IShowroom> {
    return this.commandBus.execute(new SaveShowroomCommand(showroom));
  }

  @Put('packing')
  @ApiOperation({ summary: 'Set how orders are packed and what the carriers accept' })
  @ApiOkResponse({ standardSchema: packingResponseSchema })
  async savePacking(@Body({ schema: savePackingSchema }) packing: SavePackingDto) {
    return toPackingView(await this.commandBus.execute(new SavePackingCommand(packing)));
  }

  @Put('cartons')
  @ApiOperation({ summary: 'Add a carton, or change the one with this code' })
  @ApiOkResponse({ standardSchema: cartonsResponseSchema })
  saveCarton(@Body({ schema: saveCartonSchema }) carton: SaveCartonDto): Promise<readonly IStoredCarton[]> {
    return this.commandBus.execute(new SaveCartonCommand(carton));
  }

  @Post('webhook')
  @HttpCode(200)
  @ApiOperation({ summary: 'Tell SuperAI where to report the parcels' })
  @ApiOkResponse({ standardSchema: deliverySetupResponseSchema })
  async registerWebhook() {
    await this.commandBus.execute(new RegisterWebhookCommand());
    return this.setup();
  }
}
