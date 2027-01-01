import { Inject, Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import {
  type AgentMarketingWrite,
  type IRecordedWrite,
  type IWriteRefusal,
  MarketingFacade,
} from '../../../../../growth/marketing/index.js';
import { AgentRefusedError } from '../../../domain/actions/agent-refused.error.js';
import type { IAgentAnswer, IAgentRequest } from '../../../domain/actions/agent-request.js';
import type { IApprovalGrant } from '../../../domain/approvals/approval-grant.js';
import { AGENT_ACTION_REPOSITORY, type IAgentActionRepository } from '../ports/agent-action.repository.interface.js';
import type { GrantCheck } from '../../approvals/ports/grant.verifier.interface.js';
import { ActionRecorder } from './action.recorder.js';
import { grantOf } from '../../approvals/services/checked-grant.js';

const refusedBy = ({ code, detail, reason }: IWriteRefusal) => new AgentRefusedError(code, detail, reason);

/**
 * Campaigns, posts and ads. Marketing decides and writes in a transaction that also keeps the record, and then tells the
 * platform; the action is pending until the platform has answered.
 */
@Injectable()
export class MarketingWriter {
  constructor(
    @Inject(AGENT_ACTION_REPOSITORY) private readonly actions: IAgentActionRepository,
    private readonly recorder: ActionRecorder,
    private readonly marketing: MarketingFacade,
  ) {}

  async write(
    request: IAgentRequest,
    write: AgentMarketingWrite,
    check: GrantCheck | null,
    isDryRun: boolean,
  ): Promise<IAgentAnswer> {
    const grant = await this.settleGrant(write, check);
    if (isDryRun) {
      const decision = await this.marketing.checkAgentWrite(write, grant !== null);
      if (!decision.isAllowed) throw refusedBy(decision.refusal);
      return { ref: 'dry-run', detail: `dry run: ${write.kind} is allowed (${decision.approval})` };
    }
    const kept: { id: number; answer: IAgentAnswer }[] = [];
    try {
      const result = await this.marketing.applyAgentWrite(write, grant !== null, {
        open: (transaction) => this.recorder.open(request, transaction),
        close: async (id, applied, transaction) => {
          kept.push({ id, answer: await this.close(id, request, { ...applied, grant }, transaction) });
        },
      });
      if (!result.isApplied) throw refusedBy(result.refusal);
    } catch (error) {
      // Kept already: the platform refused, and marketing took the write back.
      for (const { id } of kept) await this.actions.finish(id, 'failed');
      throw error;
    }
    const [written] = kept;
    if (!written) throw new Error('Marketing did not keep a record of the write.');
    await this.actions.finish(written.id, 'applied');
    return written.answer;
  }

  /** A pause or a lower budget is always allowed, whatever is wrong with a grant it came with. */
  private async settleGrant(write: AgentMarketingWrite, check: GrantCheck | null): Promise<IApprovalGrant | null> {
    if (check === null || 'grant' in check) return grantOf(check);
    const decision = await this.marketing.checkAgentWrite(write, false);
    return decision.isAllowed && decision.approval === 'protective' ? null : grantOf(check);
  }

  private close(
    id: number,
    request: IAgentRequest,
    { detail, undo, approval, capabilities, grant }: IRecordedWrite & { readonly grant: IApprovalGrant | null },
    transaction: ITransaction,
  ): Promise<IAgentAnswer> {
    return this.recorder.close(
      id,
      request,
      {
        detail,
        undo: undo && { module: 'marketing', undo },
        writeClass: approval === 'protective' ? 'protective' : 'shop_change',
        approval,
        capabilities,
        grant,
      },
      transaction,
      'pending',
    );
  }
}
