import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IShipmentRepository, SHIPMENT_REPOSITORY } from '../../ports/shipment.repository.interface.js';
import { ShipmentTracker } from '../../services/shipment.tracker.js';
import { SyncShipmentsCommand } from './sync-shipments.command.js';

const SYNC_AGAIN_MS = 15 * 60_000;
const BATCH = 20;

@CommandHandler(SyncShipmentsCommand)
export class SyncShipmentsHandler implements ICommandHandler<SyncShipmentsCommand> {
  constructor(
    @Inject(SHIPMENT_REPOSITORY) private readonly shipments: IShipmentRepository,
    private readonly tracker: ShipmentTracker,
  ) {}

  async execute(): Promise<void> {
    const syncedBefore = new Date(Date.now() - SYNC_AGAIN_MS);
    for (const shipment of await this.shipments.listToSync(syncedBefore, BATCH)) await this.tracker.refresh(shipment);
  }
}
