import { z } from 'zod';
import { MAX_MESSAGES } from '../services/mcp-settings.service.js';

/** Fewer than this stops a single person in the middle of a question. */
const MIN_MESSAGES = 30;

const settingFields = {
  isOn: z.boolean(),
  /** Messages of one address in 15 minutes. */
  messageLimit: z.int().min(MIN_MESSAGES).max(MAX_MESSAGES),
};
const counts = { calls: z.int(), errors: z.int(), blocked: z.int() };

export const mcpUsageQuerySchema = z.object({ days: z.coerce.number().int().min(1).max(90).default(30) });

export const changeMcpSchema = z.object({
  ...settingFields,
  closedTools: z.array(z.string().max(100)).max(50),
  expectedVersion: z.int().min(0),
});
export type ChangeMcpDto = z.output<typeof changeMcpSchema>;

export const mcpResponseSchema = z.object({
  ...settingFields,
  version: z.int(),
  minMessageLimit: z.int(),
  maxMessageLimit: z.int(),
  /** Where assistants connect. */
  address: z.string(),
  tools: z.array(
    z.object({ name: z.string(), title: z.string(), description: z.string(), isOn: z.boolean(), ...counts }),
  ),
  /** Every day of the period, the oldest first. */
  days: z.array(z.object({ day: z.iso.date(), ...counts })),
});
export type McpDto = z.output<typeof mcpResponseSchema>;
export const messageLimits = { minMessageLimit: MIN_MESSAGES, maxMessageLimit: MAX_MESSAGES };
