import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler, QueryBus } from '@nestjs/cqrs';
import { InvalidRequestError } from '#common/domain/errors.js';
import { AGENT_SERVER, type IAgentServer } from '../../ports/agent-server.interface.js';
import { GetProposalQuery } from '../../queries/get-proposal/get-proposal.query.js';
import { answerOf } from '../../services/agent-answer.js';
import { ProposalDecider } from '../../services/proposal.decider.js';
import { DecideProposalCommand } from './decide-proposal.command.js';

@CommandHandler(DecideProposalCommand)
export class DecideProposalHandler implements ICommandHandler<DecideProposalCommand> {
  constructor(
    @Inject(AGENT_SERVER) private readonly server: IAgentServer,
    private readonly proposals: ProposalDecider,
    private readonly queryBus: QueryBus,
  ) {}

  async execute({ threadId, wanted, approver }: DecideProposalCommand): Promise<void> {
    const { decision, optionId, confirmTotalVnd, note } = wanted;
    const { options } = await this.queryBus.execute(new GetProposalQuery(threadId, approver.userId));
    const totalVnd = options.find((option) => option.optionId === optionId)?.totalVnd ?? 0;
    if (decision === 'approve' && (confirmTotalVnd ?? 0) !== totalVnd)
      throw new InvalidRequestError(`This option can cost ${totalVnd} VND. Send that as confirmTotalVnd.`, {
        reason: 'TOTAL_NOT_CONFIRMED',
      });
    const resume = await this.proposals.decide(approver, threadId, {
      ...{ type: decision === 'answer' ? 'respond' : decision, option_id: optionId, note },
      confirm_total_vnd: confirmTotalVnd,
    });
    // The agent works on it for minutes, whoever still waits here.
    const body = { assistant_id: 'improvement', command: { resume } };
    const actor = { role: 'owner', subject: String(approver.userId) } as const;
    answerOf(await this.server.send({ actor, method: 'POST', path: `/threads/${threadId}/runs`, body }));
  }
}
