import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { ConflictError } from '#common/domain/errors.js';
import { type IRefundView, RefundsFacade } from '../../../../../../sales/refunds/index.js';
import { type IPawnRepository, PAWN_REPOSITORY } from '../../ports/pawn.repository.interface.js';
import { type PawnRefundRequest, RequestPawnRefundCommand } from './request-pawn-refund.command.js';

@CommandHandler(RequestPawnRefundCommand)
export class RequestPawnRefundHandler implements ICommandHandler<RequestPawnRefundCommand> {
  constructor(
    @Inject(PAWN_REPOSITORY) private readonly pawns: IPawnRepository,
    private readonly refunds: RefundsFacade,
  ) {}

  async execute({ request, ownerUserId }: RequestPawnRefundCommand): Promise<IRefundView> {
    if (request.purpose === 'pawn_disposal_surplus') await this.assertSignedAccount(request);
    return this.refunds.request(request, ownerUserId);
  }

  /** The surplus only goes to the account the customer signed for. The ledger is append-only, so this stays true. */
  private async assertSignedAccount({ entityId, account }: PawnRefundRequest): Promise<void> {
    const entries = await this.pawns.listDisposalEntries(entityId);
    const signed = entries.findLast(({ statement }) => statement?.payoutAccount)?.statement?.payoutAccount;
    if (
      account.bank !== signed?.bankName ||
      account.number !== signed.accountNumber ||
      account.holder !== signed.holderName
    )
      throw new ConflictError('Use the account in the statement the customer signed.');
  }
}
