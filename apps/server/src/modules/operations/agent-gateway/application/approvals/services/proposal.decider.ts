import { Inject, Injectable } from '@nestjs/common';
import { ConflictError, InvalidRequestError } from '#common/domain/errors.js';
import { applyEdits, toGranted } from '../../../domain/actions/planned-action.js';
import type { IApprover } from '../approver.js';
import { parseDecision, proposalDecisionSchema } from '../../assistant/decision.schema.js';
import { GRANT_SIGNER, type IGrantSigner } from '../ports/grant.signer.interface.js';
import { findProposal } from '../../copilot/thread-state.schema.js';
import { HighRiskGate } from './high-risk.gate.js';
import { ThreadReader } from '../../copilot/services/thread.reader.js';

/** Answers a proposal of the agent. An approval carries a grant for exactly the requests the person saw. */
@Injectable()
export class ProposalDecider {
  constructor(
    @Inject(GRANT_SIGNER) private readonly signer: IGrantSigner,
    private readonly threads: ThreadReader,
    private readonly highRisk: HighRiskGate,
  ) {}

  /** What the agent goes on with. */
  async decide({ userId, hasStepUp }: IApprover, threadId: string, resume: unknown): Promise<object> {
    const {
      type,
      note,
      option_id: chosen,
      args,
      confirm_total_vnd: total,
    } = parseDecision(proposalDecisionSchema, resume);
    const answer = { type, approver: String(userId), ...(note !== undefined && { note }) };
    if (type === 'reject' || type === 'respond') return answer;

    const proposal = findProposal(await this.threads.readState(userId, threadId));
    if (!proposal) throw new ConflictError('This proposal no longer waits for you.', { reason: 'NOTHING_TO_DECIDE' });
    const optionId = chosen ?? proposal.recommended_option_id;
    const option = proposal.options.find(({ option_id: id }) => id === optionId);
    if (!option) throw new InvalidRequestError('The proposal has no such option.', { reason: 'OPTION_NOT_FOUND' });
    const isEdited = type === 'edit';
    if (isEdited && !args) throw new InvalidRequestError('Say what to edit.', { reason: 'DECISION_NOT_VALID' });
    const edits = isEdited && args ? args : {};
    const actions = applyEdits(option.actions, edits);
    const decision = { ...answer, option_id: option.option_id, args: edits };
    if (actions.length === 0) return decision;

    const isHighRisk = option.tier === 'high';
    const checked = { userId, hasStepUp, threadId, option, isEdited, confirmedTotalVnd: total ?? null };
    if (isHighRisk) await this.highRisk.assertApproved(checked);
    const { token, jti } = await this.signer.sign({
      approverUserId: userId,
      threadId,
      of: { option_id: option.option_id },
      actions: actions.map(toGranted),
    });
    if (isHighRisk) await this.highRisk.tellAdmins(checked, jti);
    return { ...decision, grant: token };
  }
}
