import { memberTier } from '@mu/domain';
import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import {
  type IPointsRule,
  orderPointsEntry,
  returnControlDays,
} from '../../../../domain/points/order-points.policy.js';
import { type IPointLedger, POINT_LEDGER } from '../../ports/point-ledger.interface.js';
import { type IPurchaseRecords, PURCHASE_RECORDS } from '../../ports/purchase-records.interface.js';
import { PointRecorder } from '../../services/point.recorder.js';
import { CreditOrderPointsCommand } from './credit-order-points.command.js';

/** Before any policy is approved, an order gets its points as soon as it is completed. */
const RULE_WITHOUT_POLICY: IPointsRule = { returnControlDays: 0, policyVersion: 1 };

@CommandHandler(CreditOrderPointsCommand)
export class CreditOrderPointsHandler implements ICommandHandler<CreditOrderPointsCommand> {
  constructor(
    @Inject(PURCHASE_RECORDS) private readonly purchases: IPurchaseRecords,
    @Inject(POINT_LEDGER) private readonly ledger: IPointLedger,
    private readonly recorder: PointRecorder,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
  ) {}

  execute({ orderId, options: { catchUp, isRecount = false } }: CreditOrderPointsCommand): Promise<number | null> {
    return this.unitOfWork.run(async (transaction) => {
      const customerUserId = (await this.purchases.findPurchase(orderId, transaction))?.customerUserId;
      if (customerUserId === undefined) return null;
      await this.ledger.lockMember(customerUserId, transaction);
      // Read again: another refund of the order may have been counted while this one waited for the lock.
      const purchase = await this.purchases.findPurchase(orderId, transaction);
      if (!purchase) return null;
      const entries = await this.ledger.listOrderEntries(customerUserId, orderId, transaction);
      if (isRecount && !entries.length) return null;
      const policy = await this.purchases.findPointsPolicy(transaction);
      const rule = policy
        ? { returnControlDays: returnControlDays(policy.settings), policyVersion: policy.version }
        : RULE_WITHOUT_POLICY;
      const entry = orderPointsEntry(
        purchase,
        entries,
        memberTier(await this.ledger.lifetimePoints(customerUserId, transaction)).name,
        rule,
        new Date(),
        catchUp,
      );
      if (!entry) return null;
      await this.recorder.record(entry, { source: 'order', entityId: orderId }, transaction);
      return entry.balanceDelta;
    });
  }
}
