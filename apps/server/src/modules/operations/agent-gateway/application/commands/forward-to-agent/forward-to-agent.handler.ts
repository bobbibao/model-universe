import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { ForbiddenError } from '#common/domain/errors.js';
import { isAllowedRoute } from '../../../domain/agent-route.policy.js';
import { AGENT_SERVER, type IAgentServer, type IAgentServerReply } from '../../ports/agent-server.interface.js';
import { RunPreparer } from '../../services/run.preparer.js';
import { ForwardToAgentCommand } from './forward-to-agent.command.js';

@CommandHandler(ForwardToAgentCommand)
export class ForwardToAgentHandler implements ICommandHandler<ForwardToAgentCommand> {
  constructor(
    @Inject(AGENT_SERVER) private readonly server: IAgentServer,
    private readonly runs: RunPreparer,
  ) {}

  async execute({ approver, request }: ForwardToAgentCommand): Promise<IAgentServerReply> {
    const { method, path, query, signal } = request;
    if (!isAllowedRoute(method, path))
      throw new ForbiddenError('The admin site does not use this part of the Agent Server.', {
        reason: 'NOT_ALLOWED_FOR_AGENT',
      });
    const { userId } = approver;
    const actor = { role: 'owner', subject: String(userId) } as const;
    if (method === 'GET') return this.server.send({ actor, method, path, query, signal });
    const body = await this.runs.prepare(approver, path, request.body);
    return this.server.send({ actor, method, path, query, body, signal });
  }
}
