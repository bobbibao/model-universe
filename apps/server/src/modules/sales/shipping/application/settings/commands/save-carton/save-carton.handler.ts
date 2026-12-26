import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import {
  DELIVERY_SETTINGS,
  type IDeliverySettings,
  type IStoredCarton,
} from '../../ports/delivery-settings.interface.js';
import { SaveCartonCommand } from './save-carton.command.js';

/** Answers with all cartons, as the page lists them. */
@CommandHandler(SaveCartonCommand)
export class SaveCartonHandler implements ICommandHandler<SaveCartonCommand> {
  constructor(@Inject(DELIVERY_SETTINGS) private readonly settings: IDeliverySettings) {}

  async execute({ carton }: SaveCartonCommand): Promise<readonly IStoredCarton[]> {
    await this.settings.saveCarton(carton);
    return this.settings.listCartons();
  }
}
