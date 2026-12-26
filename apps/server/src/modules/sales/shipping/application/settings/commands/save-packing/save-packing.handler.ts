import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import type { IPackingConfig } from '../../../../domain/packing/packing-config.js';
import { DELIVERY_SETTINGS, type IDeliverySettings } from '../../ports/delivery-settings.interface.js';
import { SavePackingCommand } from './save-packing.command.js';

@CommandHandler(SavePackingCommand)
export class SavePackingHandler implements ICommandHandler<SavePackingCommand> {
  constructor(@Inject(DELIVERY_SETTINGS) private readonly settings: IDeliverySettings) {}

  async execute({ packing }: SavePackingCommand): Promise<IPackingConfig> {
    await this.settings.savePacking(packing);
    return packing;
  }
}
