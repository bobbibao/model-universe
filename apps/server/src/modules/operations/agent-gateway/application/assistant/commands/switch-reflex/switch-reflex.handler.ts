import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { NotFoundError } from '#common/domain/errors.js';
import { type IReflex, type IReflexBook, REFLEX_BOOK } from '../../ports/reflex-book.interface.js';
import { SwitchReflexCommand } from './switch-reflex.command.js';

@CommandHandler(SwitchReflexCommand)
export class SwitchReflexHandler implements ICommandHandler<SwitchReflexCommand> {
  constructor(
    @Inject(REFLEX_BOOK) private readonly book: IReflexBook,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(AUDIT_LOG) private readonly auditLog: IAuditLog,
  ) {}

  /** The wish is in the log first: the agent, which keeps the answer, is another program. */
  async execute({ reflexId, isOn, actorUserId }: SwitchReflexCommand): Promise<IReflex> {
    await this.unitOfWork.run((transaction) =>
      this.auditLog.record(
        {
          actorUserId,
          action: 'agent.switchReflex',
          entityType: 'assistant_reflex',
          entityId: reflexId,
          details: { isOn },
        },
        transaction,
      ),
    );
    const reflex = await this.book.switch(reflexId, isOn);
    if (!reflex) throw new NotFoundError('The learned answer was not found.');
    return reflex;
  }
}
