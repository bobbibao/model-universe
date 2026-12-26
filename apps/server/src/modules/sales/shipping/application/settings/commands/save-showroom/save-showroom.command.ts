import { Command } from '@nestjs/cqrs';
import type { IShowroom } from '../../../../domain/delivery-setup.js';

export class SaveShowroomCommand extends Command<IShowroom> {
  constructor(readonly showroom: IShowroom) {
    super();
  }
}
