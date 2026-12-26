import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { NotFoundError } from '#common/domain/errors.js';
import { GUARANTEE_CANCELLED } from '../../../../domain/guarantees/guarantee.entity.js';
import { GUARANTEE_REPOSITORY, type IGuaranteeRepository } from '../../ports/guarantee.repository.interface.js';
import { ListingLocker } from '../../../listings/services/listing.locker.js';
import { ListingRecorder } from '../../../listings/services/listing.recorder.js';
import { CancelGuaranteeCommand } from './cancel-guarantee.command.js';

@CommandHandler(CancelGuaranteeCommand)
export class CancelGuaranteeHandler implements ICommandHandler<CancelGuaranteeCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(GUARANTEE_REPOSITORY) private readonly guarantees: IGuaranteeRepository,
    private readonly locker: ListingLocker,
    private readonly recorder: ListingRecorder,
  ) {}

  execute({ listingId, sellerUserId, guaranteeId }: CancelGuaranteeCommand): Promise<void> {
    return this.unitOfWork.run(async (transaction) => {
      const { listing } = await this.locker.lock(listingId, transaction, sellerUserId);
      const guarantees = await this.guarantees.list([listingId], transaction);
      const guarantee = guarantees.find(({ props }) => props.id === guaranteeId);
      if (!guarantee) throw new NotFoundError('The requested record was not found.');
      guarantee.assertCanCancel();
      if (guarantee.props.isCancelled) return;
      // The terms themselves cannot change, so the history of the listing says that they are withdrawn.
      const change = { actorUserId: sellerUserId, action: GUARANTEE_CANCELLED, details: { guaranteeId } };
      await this.recorder.note(listing, change, transaction);
    });
  }
}
