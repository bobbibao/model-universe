import { Command } from '@nestjs/cqrs';
import type { IPackingConfig } from '../../../../domain/packing/packing-config.js';

export class SavePackingCommand extends Command<IPackingConfig> {
  constructor(readonly packing: IPackingConfig) {
    super();
  }
}
