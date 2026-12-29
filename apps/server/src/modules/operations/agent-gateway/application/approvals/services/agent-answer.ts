import { UnavailableError } from '#common/domain/errors.js';
import type { IAgentServerReply } from '../ports/agent-server.interface.js';

/** What the Agent Server said, for a route of our own: its failures are not passed on. */
export const answerOf = ({ status, content }: IAgentServerReply): unknown => {
  if (status >= 400 || !('json' in content))
    throw new UnavailableError('The AI service could not answer. Try again later.', { reason: 'AGENT_UNAVAILABLE' });
  return content.json;
};
