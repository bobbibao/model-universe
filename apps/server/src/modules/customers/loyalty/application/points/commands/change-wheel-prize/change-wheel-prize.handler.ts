import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { NotFoundError } from '#common/domain/errors.js';
import { assertWheel, type IWheelPrize } from '../../../../domain/points/wheel.policy.js';
import { type IWheelRepository, WHEEL_REPOSITORY } from '../../wheel.repository.interface.js';
import { ChangeWheelPrizeCommand } from './change-wheel-prize.command.js';

@CommandHandler(ChangeWheelPrizeCommand)
export class ChangeWheelPrizeHandler implements ICommandHandler<ChangeWheelPrizeCommand> {
  constructor(
    @Inject(WHEEL_REPOSITORY) private readonly wheel: IWheelRepository,
    @Inject(AUDIT_LOG) private readonly auditLog: IAuditLog,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
  ) {}

  execute({ prizeId, staffUserId, terms }: ChangeWheelPrizeCommand): Promise<IWheelPrize> {
    return this.unitOfWork.run(async (transaction) => {
      const prizes = await this.wheel.lock(transaction);
      const before = prizes.find(({ id }) => id === prizeId);
      if (!before) throw new NotFoundError('The prize was not found.');
      const after = { ...terms, id: prizeId };
      assertWheel(prizes.map((prize) => (prize === before ? after : prize)));
      await this.wheel.change(after, transaction);
      await this.auditLog.record(
        {
          actorUserId: staffUserId,
          action: 'loyalty.changeWheelPrize',
          entityType: 'wheel_prize',
          entityId: prizeId,
          details: { before, after },
        },
        transaction,
      );
      return after;
    });
  }
}
