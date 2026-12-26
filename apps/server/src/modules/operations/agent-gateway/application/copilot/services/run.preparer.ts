import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { ForbiddenError, InvalidRequestError } from '#common/domain/errors.js';
import { omit } from '#common/domain/omit.js';
import { threadOfRun } from '../../../domain/copilot/agent-route.policy.js';
import type { IApprover } from '../../approvals/approver.js';
import { ProposalDecider } from '../../approvals/services/proposal.decider.js';
import { ToolDecider } from '../../approvals/services/tool.decider.js';

const refused = (message: string) => new ForbiddenError(message, { reason: 'NOT_ALLOWED_FOR_AGENT' });

const objectSchema = z.record(z.string(), z.unknown()).catch({});
/** A run that only answers what waits: an answer, and nothing else that would change the thread. */
const answerSchema = z.object({ input: z.null().optional(), command: z.strictObject({ resume: z.unknown() }) });
const chatSchema = z.object({ input: z.object({ messages: z.array(z.unknown()) }) });
const copySchema = z.object({ input: z.object({ request: objectSchema }) });

/**
 * What somebody decided is carried out to its end. Without this the Agent Server drops a run when the page that sent it
 * is closed, and the proposal neither waits nor is done.
 */
const CARRIED_OUT = { on_disconnect: 'continue' } as const;

/** Decides what a browser may start, and builds every approval itself. */
@Injectable()
export class RunPreparer {
  constructor(
    private readonly proposals: ProposalDecider,
    private readonly tools: ToolDecider,
  ) {}

  async prepare(approver: IApprover, path: string, written: unknown): Promise<object> {
    const body = objectSchema.parse(written);
    if (path === '/runs') {
      if (body.assistant_id !== 'monitor' || body.command !== undefined)
        throw refused('Only the monitor can be started like this.');
      return { ...body, input: {} };
    }
    if (path === '/threads') {
      // The Agent Server or the monitor name a thread, never a browser.
      return omit(body, 'thread_id', 'if_exists');
    }
    const threadId = threadOfRun(path);
    return threadId === null ? body : this.run(approver, threadId, body);
  }

  private async run(approver: IApprover, threadId: string, body: Readonly<Record<string, unknown>>): Promise<object> {
    switch (body.assistant_id) {
      case 'marketing_copy': {
        const { data } = copySchema.safeParse(body);
        if (!data || body.command !== undefined) throw new InvalidRequestError('The request for a text is not valid.');
        return { assistant_id: 'marketing_copy', input: { request: data.input.request } };
      }
      case 'improvement':
        return {
          ...body,
          ...CARRIED_OUT,
          command: { resume: await this.proposals.decide(approver, threadId, answerIn(body)) },
        };
      case 'assistant': {
        if (body.command !== undefined)
          return { ...body, ...CARRIED_OUT, command: await this.tools.decide(approver, threadId, answerIn(body)) };
        const { data } = chatSchema.safeParse(body);
        if (!data) throw refused('Only messages can be sent to the assistant.');
        // Grants live in the state of the thread; they never come from a browser.
        return { ...body, input: { messages: data.input.messages } };
      }
      default:
        throw refused('This agent cannot be started from here.');
    }
  }
}

const answerIn = (body: unknown): unknown => {
  const { data } = answerSchema.safeParse(body);
  if (!data) throw refused('Only an answer to what waits can be sent.');
  return data.command.resume;
};
