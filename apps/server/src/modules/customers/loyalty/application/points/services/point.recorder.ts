import { Inject, Injectable } from '@nestjs/common';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { type PointsEarnedPayload, pointsEarnedEvent } from '#events/loyalty.events.js';
import type { INewLedgerEntry } from '../../../domain/points/ledger-entry.js';
import { type IPointLedger, POINT_LEDGER } from '../ports/point-ledger.interface.js';

/** Writes to the ledger and tells the member about new points, once. */
@Injectable()
export class PointRecorder {
  constructor(
    @Inject(POINT_LEDGER) private readonly ledger: IPointLedger,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
  ) {}

  async record(
    entry: INewLedgerEntry,
    source: Pick<PointsEarnedPayload, 'source' | 'entityId'>,
    transaction: ITransaction,
  ): Promise<void> {
    const isNew = await this.ledger.add(entry, transaction);
    if (!isNew || entry.balanceDelta <= 0) return;
    const earned = { userId: entry.userId, points: entry.balanceDelta, ...source };
    await this.events.publish([pointsEarnedEvent.of(earned)], { transaction });
  }
}
