import { Logger } from '@nestjs/common';
import { UnavailableError } from '#common/domain/errors.js';
import type {
  IAgentServer,
  IAgentServerCall,
  IAgentServerReply,
} from '../../application/copilot/ports/agent-server.interface.js';
import { isStreamRoute } from '../../domain/copilot/agent-route.policy.js';
import { signActorToken } from './actor-token.js';

const TIMEOUT_MS = 120_000;
/** The page asks for the list of threads again and again; it must not wait for a server that hangs. */
const LIST_TIMEOUT_MS = 5000;

interface IHttpAgentServerOptions {
  readonly url: string | undefined;
  readonly actorSecret: string | undefined;
}

export class HttpAgentServer implements IAgentServer {
  private readonly logger = new Logger(HttpAgentServer.name);

  constructor(private readonly options: IHttpAgentServerOptions) {}

  async send({ actor, method, path, query, body, signal }: IAgentServerCall): Promise<IAgentServerReply> {
    const { url: baseUrl, actorSecret } = this.options;
    if (baseUrl === undefined || actorSecret === undefined)
      throw new UnavailableError('The AI service is not set up.', { reason: 'AGENT_NOT_CONFIGURED' });
    const signals = [
      ...(signal ? [signal] : []),
      ...(isStreamRoute(path) ? [] : [AbortSignal.timeout(path === '/threads/search' ? LIST_TIMEOUT_MS : TIMEOUT_MS)]),
    ];
    try {
      const response = await fetch(`${baseUrl}${path}${query ? `?${query}` : ''}`, {
        method,
        headers: {
          Authorization: `Bearer ${await signActorToken(actor, actorSecret)}`,
          ...(body && { 'Content-Type': 'application/json' }),
        },
        ...(body && { body: JSON.stringify(body) }),
        signal: AbortSignal.any(signals),
      });
      if (response.status === 401) {
        await response.body?.cancel();
        // Passed on, the browser would believe that its own session is over.
        this.logger.error('The Agent Server refused the actor token: is AGENT_ACTOR_SECRET the same on both sides?');
        throw new UnavailableError('The AI service did not accept the shop.', { reason: 'AGENT_REFUSED_SHOP' });
      }
      if (isStreamRoute(path) && response.ok && response.body)
        return { status: response.status, content: { events: response.body } };
      const text = await response.text();
      return { status: response.status, content: { json: text === '' ? null : (JSON.parse(text) as unknown) } };
    } catch (error) {
      if (error instanceof UnavailableError || signal?.aborted) throw error;
      this.logger.warn(`The Agent Server did not answer: ${error instanceof Error ? error.message : 'unknown'}`);
      throw new UnavailableError('The AI service is unavailable. Try again later.', {
        reason: 'AGENT_UNAVAILABLE',
        isRetryable: true,
        cause: error,
      });
    }
  }
}
