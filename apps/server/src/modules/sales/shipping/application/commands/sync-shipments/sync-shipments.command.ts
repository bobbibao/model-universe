import { Command } from '@nestjs/cqrs';

/** The minute job: parcels whose carrier did not call. */
export class SyncShipmentsCommand extends Command<void> {}
