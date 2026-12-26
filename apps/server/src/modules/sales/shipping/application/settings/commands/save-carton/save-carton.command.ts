import { Command } from '@nestjs/cqrs';
import type { IStoredCarton } from '../../ports/delivery-settings.interface.js';

export class SaveCartonCommand extends Command<readonly IStoredCarton[]> {
  constructor(readonly carton: IStoredCarton) {
    super();
  }
}
