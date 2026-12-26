import { Inject, Injectable } from '@nestjs/common';
import { type ITransaction, type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { NotFoundError } from '#common/domain/errors.js';
import type { Buyback } from '../../../domain/buybacks/buyback.entity.js';
import { BUYBACK_REPOSITORY, type IBuybackRepository } from '../ports/buyback.repository.interface.js';
import type { IRequestChange, IRequestChanger, IStepNote } from '../../shared/services/request-change.interface.js';

@Injectable()
export class BuybackChanger implements IRequestChanger<Buyback> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(BUYBACK_REPOSITORY) private readonly buybacks: IBuybackRepository,
  ) {}

  change(
    change: IRequestChange,
    work: (buyback: Buyback, transaction: ITransaction) => Promise<IStepNote>,
  ): Promise<void> {
    return this.unitOfWork.run(async (transaction) => {
      const buyback = await this.lock(change, transaction);
      buyback.assertVersion(change.expectedVersion);
      await this.record(buyback, change.actorUserId, await work(buyback, transaction), transaction);
    });
  }

  async lock(
    { requestId, ownerUserId }: Pick<IRequestChange, 'requestId' | 'ownerUserId'>,
    transaction: ITransaction,
  ): Promise<Buyback> {
    const buyback = await this.buybacks.lock(requestId, transaction);
    if (!buyback || (ownerUserId !== undefined && buyback.props.userId !== ownerUserId))
      throw new NotFoundError('Buyback request not found.');
    return buyback;
  }

  async record(
    buyback: Buyback,
    actorUserId: number | null,
    note: IStepNote,
    transaction: ITransaction,
  ): Promise<void> {
    await this.buybacks.save(buyback, transaction);
    const { id: requestId, version } = buyback.props;
    const details = { version, ...note.details };
    await this.buybacks.addEvent({ requestId, actorUserId, action: note.action, details }, transaction);
  }
}
