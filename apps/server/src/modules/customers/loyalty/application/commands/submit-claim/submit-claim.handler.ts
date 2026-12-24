import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { InvalidRequestError } from '#common/domain/errors.js';
import type { IClaim } from '../../../domain/claim.entity.js';
import { CLAIM_REPOSITORY, type IClaimRepository } from '../../ports/claim.repository.interface.js';
import { type IPointLedger, POINT_LEDGER } from '../../ports/point-ledger.interface.js';
import { SubmitClaimCommand } from './submit-claim.command.js';

@CommandHandler(SubmitClaimCommand)
export class SubmitClaimHandler implements ICommandHandler<SubmitClaimCommand> {
  constructor(
    @Inject(CLAIM_REPOSITORY) private readonly claims: IClaimRepository,
    @Inject(POINT_LEDGER) private readonly ledger: IPointLedger,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
  ) {}

  async execute({ claim, evidenceIds }: SubmitClaimCommand): Promise<IClaim> {
    const { userId, transactionReference, transactionDate, claimedVnd } = claim;
    if (transactionDate > new Date())
      throw new InvalidRequestError('Choose the date of the purchase, not a later one.', { reason: 'DATE_IN_FUTURE' });
    return this.unitOfWork.run(async (transaction) => {
      await this.ledger.lockMember(userId, transaction);
      const known = await this.claims.findByReference(userId, transactionReference, transaction);
      known?.assertSame(claimedVnd, transactionDate);
      return (known ?? (await this.claims.add(claim, evidenceIds, transaction))).props;
    });
  }
}
