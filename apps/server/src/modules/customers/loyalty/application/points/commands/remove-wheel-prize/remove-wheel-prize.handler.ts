import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { NotFoundError } from '#common/domain/errors.js';
import { type IWheelRepository, WHEEL_REPOSITORY } from '../../wheel.repository.interface.js';
import { RemoveWheelPrizeCommand } from './remove-wheel-prize.command.js';

@CommandHandler(RemoveWheelPrizeCommand)
export class RemoveWheelPrizeHandler implements ICommandHandler<RemoveWheelPrizeCommand> {
  constructor(
    @Inject(WHEEL_REPOSITORY) private readonly wheel: IWheelRepository,
    @Inject(AUDIT_LOG) private readonly auditLog: IAuditLog,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
  ) {}

  execute({ prizeId, staffUserId }: RemoveWheelPrizeCommand): Promise<void> {
    return this.unitOfWork.run(async (transaction) => {
      const before = (await this.wheel.lock(transaction)).find(({ id }) => id === prizeId);
      if (!before) throw new NotFoundError('The prize was not found.');
      await this.wheel.remove(prizeId, transaction);
      await this.auditLog.record(
        {
          actorUserId: staffUserId,
          action: 'loyalty.removeWheelPrize',
          entityType: 'wheel_prize',
          entityId: prizeId,
          details: { before },
        },
        transaction,
      );
    });
  }
}
