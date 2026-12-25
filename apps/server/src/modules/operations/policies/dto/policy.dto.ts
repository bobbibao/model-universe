import { z } from 'zod';
import { pageQueryFields } from '#platform/http/request.schema.js';
import { POLICY_NAMES } from '../policies/policy-settings.policy.js';

export const policyNameSchema = z.enum(POLICY_NAMES);

export const listPoliciesSchema = z.object({ name: policyNameSchema.optional(), ...pageQueryFields });
export type ListPoliciesDto = z.output<typeof listPoliciesSchema>;

export const approvePolicySchema = z.object({
  /** The version the person read; 0 for the first one. */
  expectedVersion: z.int().min(0),
  settings: z.record(z.string(), z.unknown()),
  reason: z.string().trim().min(1).max(1000),
  /** The person confirmed the approval in so many words. */
  isConfirmed: z.literal(true),
});
export type ApprovePolicyDto = z.output<typeof approvePolicySchema>;

export const policyResponseSchema = z.object({
  id: z.int(),
  name: z.string(),
  version: z.int(),
  settings: z.record(z.string(), z.unknown()),
  reason: z.string(),
  approvedByUserId: z.int(),
  createdAt: z.iso.datetime(),
});
export type PolicyDto = z.output<typeof policyResponseSchema>;

export const policyPageResponseSchema = z.object({
  items: z.array(policyResponseSchema),
  page: z.int(),
  perPage: z.int(),
  total: z.int(),
});
