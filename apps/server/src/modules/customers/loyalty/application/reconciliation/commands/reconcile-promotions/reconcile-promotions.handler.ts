import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { promotionProblemsFoundEvent } from '#events/loyalty.events.js';
import { countProblems, previousShopDay } from '../../../../domain/reconciliation/reconciliation.policy.js';
import {
  type IReconciliationRepository,
  RECONCILIATION_REPOSITORY,
} from '../../ports/reconciliation.repository.interface.js';
import { type IShopRecords, SHOP_RECORDS } from '../../../coupons/ports/shop-records.interface.js';
import { readVoucherPolicy } from '../../../coupons/services/read-voucher-policy.js';
import { ReconcilePromotionsCommand } from './reconcile-promotions.command.js';

@CommandHandler(ReconcilePromotionsCommand)
export class ReconcilePromotionsHandler implements ICommandHandler<ReconcilePromotionsCommand> {
  constructor(
    @Inject(RECONCILIATION_REPOSITORY) private readonly reconciliations: IReconciliationRepository,
    @Inject(SHOP_RECORDS) private readonly records: IShopRecords,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
  ) {}

  async execute(): Promise<void> {
    const { day, start, end } = previousShopDay(new Date());
    if (await this.reconciliations.has(day)) return;
    const [{ policy, version }, { orders, points, problems }] = await Promise.all([
      readVoucherPolicy(this.records),
      this.reconciliations.collect(start, end),
    ]);
    const report = {
      from: start.toISOString(),
      to: end.toISOString(),
      policyVersion: version,
      orders,
      points: { ...points, reserveVnd: points.earned * policy.pointReserveVnd },
      problems,
    };
    const problemCount = countProblems(problems);
    await this.unitOfWork.run(async (transaction) => {
      const isNew = await this.reconciliations.add({ day, report, problemCount }, transaction);
      if (!isNew || !problemCount) return;
      await this.events.publish([promotionProblemsFoundEvent.of({ day, ...problems })], { transaction });
    });
  }
}
