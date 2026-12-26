import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import type { IShowroom } from '../../../../domain/settings/delivery-setup.js';
import { DELIVERY_SETTINGS, type IDeliverySettings } from '../../ports/delivery-settings.interface.js';
import { SaveShowroomCommand } from './save-showroom.command.js';

@CommandHandler(SaveShowroomCommand)
export class SaveShowroomHandler implements ICommandHandler<SaveShowroomCommand> {
  constructor(@Inject(DELIVERY_SETTINGS) private readonly settings: IDeliverySettings) {}

  async execute({ showroom }: SaveShowroomCommand): Promise<IShowroom> {
    await this.settings.saveShowroom(showroom);
    return showroom;
  }
}
