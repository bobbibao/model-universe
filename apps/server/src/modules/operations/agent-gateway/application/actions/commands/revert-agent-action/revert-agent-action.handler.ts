import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { ConflictError, InvalidRequestError, NotFoundError, UnavailableError } from '#common/domain/errors.js';
import { MarketingFacade } from '../../../../../../growth/marketing/index.js';
import { type IAgentAnswer, type IAgentRequest, REVERT } from '../../../../domain/actions/agent-request.js';
import {
  AGENT_ACTION_REPOSITORY,
  type IAgentActionRecord,
  type IAgentActionRepository,
} from '../../ports/agent-action.repository.interface.js';
import { ActionRecorder } from '../../services/action.recorder.js';
import { ActionUndoer } from '../../services/action.undoer.js';
import { RevertAgentActionCommand } from './revert-agent-action.command.js';

@CommandHandler(RevertAgentActionCommand)
export class RevertAgentActionHandler implements ICommandHandler<RevertAgentActionCommand> {
  constructor(
    @Inject(AGENT_ACTION_REPOSITORY) private readonly actions: IAgentActionRepository,
    private readonly recorder: ActionRecorder,
    private readonly undoer: ActionUndoer,
    private readonly marketing: MarketingFacade,
  ) {}

  execute({ request, ofKey, adminId }: RevertAgentActionCommand): Promise<IAgentAnswer> {
    return this.recorder.once(request, () => this.revert(request, ofKey, adminId));
  }

  private async revert(request: IAgentRequest, ofKey: string, adminId?: number): Promise<IAgentAnswer> {
    const action = await this.actions.find(ofKey);
    if (!action) throw new NotFoundError(`No action with idempotency key ${ofKey}`);
    if (action.endpoint === REVERT) throw new InvalidRequestError('A revert cannot be reverted');
    if (action.isRunning)
      throw new UnavailableError('The action is still running. Revert it in a minute.', { isRetryable: true });
    // The agent is told that there was nothing; a person would believe that the change is gone.
    if (adminId !== undefined && !action.undo)
      throw new ConflictError('This action cannot be taken back here.', { reason: 'NOTHING_TO_UNDO' });
    const undone = await this.undoMarketing(action);
    return this.recorder.record(request, async (transaction) => {
      const locked = await this.actions.lock(ofKey, transaction);
      const isReverted = locked?.status === 'reverted';
      let detail = `already reverted (by ${locked?.revertedByKey ?? '?'})`;
      if (!isReverted) {
        detail = `reverted ${action.endpoint}: ${undone ?? (await this.undoer.undo(action.undo, transaction))}`;
        await this.actions.markReverted(action.id, request.idempotencyKey, transaction);
      }
      return {
        detail,
        undo: null,
        writeClass: 'protective',
        approval: adminId === undefined ? 'protective' : 'admin',
        capabilities: [],
        grant: null,
        adminId,
      };
    });
  }

  /** It asks the platforms, so it runs before the record; doing it twice changes nothing more. */
  private async undoMarketing({ status, undo }: IAgentActionRecord): Promise<string | null> {
    return status !== 'reverted' && undo?.module === 'marketing' ? this.marketing.undoAgentWrite(undo.undo) : null;
  }
}
