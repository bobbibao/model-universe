import { Inject, Injectable } from '@nestjs/common';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import { type ITransaction, type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { NotFoundError } from '#common/domain/errors.js';
import { pawnChangedEvent } from '#events/trade-in.events.js';
import type { Pawn } from '../../../domain/pawns/pawn.entity.js';
import { type IPawnRepository, PAWN_REPOSITORY } from '../ports/pawn.repository.interface.js';
import type { IRequestChange, IRequestChanger, IStepNote } from '../../shared/services/request-change.interface.js';

@Injectable()
export class PawnChanger implements IRequestChanger<Pawn> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(PAWN_REPOSITORY) private readonly pawns: IPawnRepository,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
  ) {}

  change(change: IRequestChange, work: (pawn: Pawn, transaction: ITransaction) => Promise<IStepNote>): Promise<void> {
    return this.unitOfWork.run(async (transaction) => {
      const pawn = await this.lock(change, transaction);
      pawn.assertVersion(change.expectedVersion);
      await this.record(pawn, change.actorUserId, await work(pawn, transaction), transaction);
    });
  }

  async lock(
    { requestId, ownerUserId }: Pick<IRequestChange, 'requestId' | 'ownerUserId'>,
    transaction: ITransaction,
  ): Promise<Pawn> {
    const pawn = await this.pawns.lock(requestId, transaction);
    if (!pawn || (ownerUserId !== undefined && pawn.props.userId !== ownerUserId))
      throw new NotFoundError('Pawn contract not found.');
    return pawn;
  }

  async record(pawn: Pawn, actorUserId: number | null, note: IStepNote, transaction: ITransaction): Promise<void> {
    await this.pawns.save(pawn, transaction);
    const { id: requestId, userId: customerUserId, version } = pawn.props;
    const details = { version, ...note.details };
    await this.pawns.addEvent({ requestId, actorUserId, action: note.action, details }, transaction);
    const changed = pawnChangedEvent.of({ requestId, customerUserId, version, action: note.action });
    await this.events.publish([changed], { transaction });
  }
}
