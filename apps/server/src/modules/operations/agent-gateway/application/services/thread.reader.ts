import { Inject, Injectable } from '@nestjs/common';
import { AGENT_SERVER, type IAgentServer } from '../ports/agent-server.interface.js';

/** What a thread waits for is read from the Agent Server, never taken from a browser. */
@Injectable()
export class ThreadReader {
  constructor(@Inject(AGENT_SERVER) private readonly server: IAgentServer) {}

  async readState(userId: number, threadId: string): Promise<unknown> {
    const { content } = await this.server.send({
      actor: { role: 'owner', subject: String(userId) },
      method: 'GET',
      path: `/threads/${threadId}/state`,
    });
    return 'json' in content ? content.json : null;
  }
}
