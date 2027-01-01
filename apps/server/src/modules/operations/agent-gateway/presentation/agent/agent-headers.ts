import { z } from 'zod';
import { InvalidRequestError } from '#common/domain/errors.js';
import type { IAgentContext } from '../../domain/actions/agent-request.js';

const MAX_KEY_LENGTH = 255;
const MAX_CONTEXT_LENGTH = 4_096;
const TRACEPARENT = /^[0-9a-f]{2}-([0-9a-f]{32})-[0-9a-f]{16}-[0-9a-f]{2}$/;

/** Written down as the agent says it: too long is cut, and what is not a text becomes one. */
const said = z
  .union([z.string(), z.number(), z.boolean()])
  .nullish()
  .catch(null)
  .transform((value) => (value === null || value === undefined ? null : String(value).slice(0, MAX_KEY_LENGTH)));

const contextSchema = z
  .object({
    thread_id: said,
    run_id: said,
    option_id: said,
    action_id: said,
    step_no: z.int().nullish().catch(null),
    risk_tier: said,
    model_profile: said,
    prompt_version: said,
  })
  .transform((context): IAgentContext => ({
    threadId: context.thread_id,
    runId: context.run_id,
    optionId: context.option_id,
    actionId: context.action_id,
    stepNo: context.step_no ?? null,
    riskTier: context.risk_tier,
    modelProfile: context.model_profile,
    promptVersion: context.prompt_version,
  }));

/** The header `X-Agent-Context`. */
export const parseContext = (header: string | undefined): IAgentContext => {
  if ((header?.length ?? 0) > MAX_CONTEXT_LENGTH)
    throw new InvalidRequestError(`X-Agent-Context is longer than ${MAX_CONTEXT_LENGTH} characters`);
  let value: unknown;
  try {
    value = JSON.parse(header === undefined || header === '' ? '{}' : header);
  } catch {
    value = null;
  }
  const context = contextSchema.safeParse(value);
  if (!context.success) throw new InvalidRequestError('X-Agent-Context must be a JSON object');
  return context.data;
};

export const parseKey = (header: string | undefined): string => {
  const key = header?.trim() ?? '';
  if (key === '') throw new InvalidRequestError('Idempotency-Key header is required');
  if (key.length > MAX_KEY_LENGTH)
    throw new InvalidRequestError(`Idempotency-Key must be at most ${MAX_KEY_LENGTH} characters`);
  return key;
};

/** Of a W3C `traceparent`. */
export const traceIdOf = (header: string | undefined): string | null =>
  TRACEPARENT.exec(header?.trim().toLowerCase() ?? '')?.[1] ?? null;
