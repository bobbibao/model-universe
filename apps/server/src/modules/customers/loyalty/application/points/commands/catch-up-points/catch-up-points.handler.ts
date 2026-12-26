import { Inject } from '@nestjs/common';
import { CommandBus, CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { pointsCutoff, returnControlDays } from '../../../../domain/points/order-points.policy.js';
import { type IPurchaseRecords, PURCHASE_RECORDS } from '../../ports/purchase-records.interface.js';
import { requirePointsPolicy } from '../../services/require-points-policy.js';
import { CreditOrderPointsCommand } from '../credit-order-points/credit-order-points.command.js';
import { CatchUpPointsCommand, type ICaughtUpPoints } from './catch-up-points.command.js';

const BATCH_SIZE = 200;
const BEGINNING = new Date(0);

@CommandHandler(CatchUpPointsCommand)
export class CatchUpPointsHandler implements ICommandHandler<CatchUpPointsCommand> {
  constructor(
    @Inject(PURCHASE_RECORDS) private readonly purchases: IPurchaseRecords,
    private readonly commandBus: CommandBus,
    @Inject(AUDIT_LOG) private readonly auditLog: IAuditLog,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
  ) {}

  async execute({ staffUserId, reason }: CatchUpPointsCommand): Promise<ICaughtUpPoints> {
    const { settings } = await this.unitOfWork.run(async (transaction) => {
      const policy = await requirePointsPolicy(this.purchases, transaction);
      await this.auditLog.record(
        {
          actorUserId: staffUserId,
          action: 'loyalty.catchUpPoints',
          entityType: 'commerce_policy',
          entityId: policy.version,
          details: { reason },
        },
        transaction,
      );
      return policy;
    });
    const cutoff = pointsCutoff(returnControlDays(settings), new Date());
    const credited = { orders: 0, points: 0 };
    for (;;) {
      const batch = { orders: 0, points: 0 };
      for (const orderId of await this.purchases.listWithoutPoints(BEGINNING, cutoff, BATCH_SIZE)) {
        const points = await this.commandBus.execute(
          new CreditOrderPointsCommand(orderId, { catchUp: { staffUserId, reason } }),
        );
        if (points === null) continue;
        batch.orders++;
        batch.points += points;
      }
      credited.orders += batch.orders;
      credited.points += batch.points;
      if (batch.orders === 0) return credited;
    }
  }
}
