import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { assertWheel, type IWheelPrize } from '../../../../domain/points/wheel.policy.js';
import { type IWheelRepository, WHEEL_REPOSITORY } from '../../wheel.repository.interface.js';
import { AddWheelPrizeCommand } from './add-wheel-prize.command.js';

@CommandHandler(AddWheelPrizeCommand)
export class AddWheelPrizeHandler implements ICommandHandler<AddWheelPrizeCommand> {
  constructor(
    @Inject(WHEEL_REPOSITORY) private readonly wheel: IWheelRepository,
    @Inject(AUDIT_LOG) private readonly auditLog: IAuditLog,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
  ) {}

  execute({ staffUserId, terms }: AddWheelPrizeCommand): Promise<IWheelPrize> {
    return this.unitOfWork.run(async (transaction) => {
      assertWheel([...(await this.wheel.lock(transaction)), terms]);
      const after = await this.wheel.add(terms, transaction);
      await this.auditLog.record(
        {
          actorUserId: staffUserId,
          action: 'loyalty.addWheelPrize',
          entityType: 'wheel_prize',
          entityId: after.id,
          details: { after },
        },
        transaction,
      );
      return after;
    });
  }
}
