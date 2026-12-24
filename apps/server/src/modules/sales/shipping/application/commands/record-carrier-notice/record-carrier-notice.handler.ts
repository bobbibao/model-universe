import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { ShipmentTracker } from '../../services/shipment.tracker.js';
import { RecordCarrierNoticeCommand } from './record-carrier-notice.command.js';

@CommandHandler(RecordCarrierNoticeCommand)
export class RecordCarrierNoticeHandler implements ICommandHandler<RecordCarrierNoticeCommand> {
  constructor(private readonly tracker: ShipmentTracker) {}

  execute({ notice }: RecordCarrierNoticeCommand): Promise<boolean> {
    return this.tracker.receive(notice);
  }
}
