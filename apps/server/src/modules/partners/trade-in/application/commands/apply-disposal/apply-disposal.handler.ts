import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError } from '#common/domain/errors.js';
import { isCompound } from '../../../domain/pawn-interest.policy.js';
import { isSameSale } from '../../../domain/pawn-disposal.policy.js';
import { type IPawnRepository, PAWN_REPOSITORY } from '../../ports/pawn.repository.interface.js';
import { type IShopRecords, SHOP_RECORDS } from '../../ports/shop-records.interface.js';
import { DisposalReader } from '../../services/disposal.reader.js';
import { PawnChanger } from '../../services/pawn.changer.js';
import { ApplyDisposalCommand } from './apply-disposal.command.js';

const stale = (message: string) => new ConflictError(message, { reason: 'PAWN_STATEMENT_STALE' });

/** Lock order: order of the sale, contract. */
@CommandHandler(ApplyDisposalCommand)
export class ApplyDisposalHandler implements ICommandHandler<ApplyDisposalCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(PAWN_REPOSITORY) private readonly pawns: IPawnRepository,
    @Inject(SHOP_RECORDS) private readonly records: IShopRecords,
    private readonly disposals: DisposalReader,
    private readonly changer: PawnChanger,
  ) {}

  execute({ change, amendmentReference }: ApplyDisposalCommand): Promise<void> {
    const { requestId, actorUserId, expectedVersion } = change;
    return this.unitOfWork.run(async (transaction) => {
      const signed = (await this.pawns.find(requestId))?.props.disposalStatement;
      await this.records.lockSaleOrders(signed ? [signed.orderItemId] : [], transaction);
      const pawn = await this.changer.lock(change, transaction);
      const { terms } = pawn.assertDisposed();
      pawn.assertVersion(expectedVersion);
      const statement = pawn.signedStatement();
      const { orderItemId, previousProceedsVnd } = statement;

      const sale = await this.disposals.sale(pawn, orderItemId, transaction);
      const entries = await this.pawns.listDisposalEntries(requestId, transaction);
      const earlier = entries.findLast((entry) => entry.orderItemId === orderItemId);
      if (!isSameSale(statement, sale) || (earlier?.statement?.netProceedsVnd ?? 0) !== previousProceedsVnd)
        throw stale('The proceeds of the sale changed. The customer has to sign a new statement.');

      const amountVnd = sale.netProceedsVnd - previousProceedsVnd;
      const costsVnd = statement.costs.reduce((sum, cost) => sum + cost.amountVnd, 0);
      const amountsAt = (at: Date) => {
        const planned = this.disposals.plannedSale({ orderItemId, amountVnd, costsVnd }, at);
        return this.disposals.amounts(pawn, [...entries, planned], at, transaction);
      };
      const now = new Date();
      const amounts = await amountsAt(now);
      // Interest goes on after the signature only when the customer agreed to that.
      const isAccruing = isCompound(terms.policy) && statement.accrualAcknowledged === true;
      const signedAmounts = isAccruing ? await amountsAt(new Date(statement.asOf)) : amounts;
      if (signedAmounts.interestVnd !== statement.interestVnd)
        throw stale('The interest changed since the statement. Withdraw it and sign a new one.');

      await this.pawns.addDisposalEntry(
        {
          pawnContractId: requestId,
          actorUserId,
          kind: earlier ? 'sale_revision' : 'sale',
          amountVnd,
          costsVnd,
          orderItemId,
          externalReference: null,
          statement,
          reason: amendmentReference,
        },
        transaction,
      );
      pawn.recordDisposalMoney(amounts.remainingVnd === 0, now);
      const details = { statement, amendmentReference, ...amounts };
      await this.changer.record(pawn, actorUserId, { action: 'disposal_applied', details }, transaction);
    });
  }
}
