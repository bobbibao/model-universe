import { Inject, Injectable } from '@nestjs/common';
import { ConflictError, InvalidRequestError } from '#common/domain/errors.js';
import { COPILOT_TOOLS, type IToolCall, plannedActionOf } from '../../../domain/copilot/copilot-tool.js';
import { applyEdits, type IPlannedAction, toGranted } from '../../../domain/actions/planned-action.js';
import { canonicalJson } from '../../../domain/actions/request-hash.js';
import type { IApprover } from '../approver.js';
import { parseDecision, toolDecisionsSchema } from '../../assistant/decision.schema.js';
import { GRANT_SIGNER, type IGrantSigner } from '../ports/grant.signer.interface.js';
import { findToolReview } from '../../copilot/thread-state.schema.js';
import { ThreadReader } from '../../copilot/services/thread.reader.js';

type ToolReview = NonNullable<ReturnType<typeof findToolReview>>;

const invalid = (message: string) => new InvalidRequestError(message, { reason: 'DECISION_NOT_VALID' });

/** The paused calls are listed in the order the model made them, without their ids. */
const pausedCalls = ({ action_requests: requests, calls }: ToolReview): IToolCall[] => {
  let next = 0;
  return requests.map(({ name, args }) => {
    const index = calls.findIndex(
      (call, at) => at >= next && call.name === name && canonicalJson(call.args) === canonicalJson(args),
    );
    const call = calls[index];
    if (!call) throw new ConflictError('What waits for you has changed. Load it again.', { reason: 'CALLS_CHANGED' });
    next = index + 1;
    return call;
  });
};

/** Answers the copilot, which waits before it writes. Every approved write gets a grant for exactly that request. */
@Injectable()
export class ToolDecider {
  constructor(
    @Inject(GRANT_SIGNER) private readonly signer: IGrantSigner,
    private readonly threads: ThreadReader,
  ) {}

  /** The command the thread goes on with; the tools find their grants in its state. */
  async decide({ userId }: IApprover, threadId: string, resume: unknown): Promise<object> {
    const { decisions: given } = parseDecision(toolDecisionsSchema, resume);
    const review = findToolReview(await this.threads.readState(userId, threadId));
    if (!review) throw new ConflictError('Nothing waits for you any more.', { reason: 'NOTHING_TO_DECIDE' });
    if (given.length > review.action_requests.length) throw invalid('There are more decisions than calls that wait.');
    const calls = pausedCalls(review);

    const decisions: object[] = [];
    const granted: IPlannedAction[] = [];
    for (const [index, call] of calls.entries()) {
      const decision = given[index];
      if (!decision) throw invalid('Give one decision for each call that waits.');
      const { type, args, note } = decision;
      if (!review.review_configs[index]?.allowed_decisions.includes(type)) throw invalid(`${call.name}: not ${type}.`);
      if (type === 'reject') {
        decisions.push(note ? { type, message: note } : { type });
        continue;
      }
      const planned = plannedActionOf(threadId, call);
      const action = type === 'edit' ? edited(planned, args) : planned;
      decisions.push(
        type === 'edit' ? { type, edited_action: { name: call.name, args: argsOf(call, action) } } : { type },
      );
      if (action && !COPILOT_TOOLS.get(call.name)?.isProtective) granted.push(action);
    }
    if (granted.length === 0) return { resume: { decisions } };
    const { token } = await this.signer.sign({
      approverUserId: userId,
      threadId,
      of: { tool_call_ids: granted.map(({ actionId }) => actionId) },
      actions: granted.map(toGranted),
    });
    const approvalGrants = Object.fromEntries(granted.map(({ actionId }) => [actionId, token]));
    return { resume: { decisions }, update: { approval_grants: approvalGrants } };
  }
}

/** Only a write of the shop has fields to edit; a note for the memory is approved or not. */
const edited = (planned: IPlannedAction | null, args: IToolCall['args'] | undefined): IPlannedAction | null => {
  if (!planned || !args) throw invalid('This cannot be edited like that.');
  return applyEdits([planned], args)[0] ?? null;
};

/** The arguments the tool runs with: the edited body, and the ref the address was made of. */
const argsOf = ({ args: { ref } }: IToolCall, action: IPlannedAction | null) => ({
  ...action?.body,
  ...(ref !== undefined && { ref }),
});
