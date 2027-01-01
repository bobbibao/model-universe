import type { operations } from '@mu/api-client';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';

type ListPolicies = operations['AdminPoliciesController_list_v1'];
type PolicyKey = NonNullable<NonNullable<ListPolicies['parameters']['query']>['name']>;
export type Policy = ListPolicies['responses'][200]['content']['application/json']['items'][number];
export type PolicyApproval =
  operations['AdminPoliciesController_approve_v1']['requestBody']['content']['application/json'];

export const POLICY_NAMES = ['loyalty', 'voucher', 'reservation', 'pawn', 'marketplace', 'buyback'] as const;

export type PolicyName = (typeof POLICY_NAMES)[number];

const POLICIES = '/api/v1/admin/policies';
/** More versions of one policy than anybody reads. */
const HISTORY = 100;

export const versionsOf = async (name: PolicyKey, perPage: number): Promise<readonly Policy[]> =>
  bodyOf(await shopApi.GET(POLICIES, { params: { query: { name, perPage } } })).items;

/** The version in force of each policy, and every version of the open one, the latest first. */
export const loadPolicies = async (opened: PolicyName) => {
  const versions = await Promise.all(POLICY_NAMES.map((name) => versionsOf(name, name === opened ? HISTORY : 1)));
  return POLICY_NAMES.map((name, index) => ({ name, versions: versions[index] ?? [] }));
};

export const approvePolicy = async (name: PolicyKey, body: PolicyApproval): Promise<void> => {
  bodyOf(await shopApi.POST(`${POLICIES}/{name}/approval`, { params: { path: { name } }, body }));
};
