import type { operations } from '@mu/api-client';
import { assertDone, bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import type { ConditionNode } from './condition-tree';

export type ConditionDraft = Pick<
  ConditionNode,
  | 'parentId'
  | 'nameVi'
  | 'nameEn'
  | 'description'
  | 'selectable'
  | 'selectionMode'
  | 'itemTypes'
  | 'sortOrder'
  | 'isActive'
>;

type ConditionChange =
  operations['AdminConditionTreeController_update_v1']['requestBody']['content']['application/json'];

const PATH = '/api/v1/admin/condition-nodes/{nodeId}';

/** Without an English name the server takes the Vietnamese one. */
const withoutEmptyName = <TDraft extends { readonly nameEn?: string }>({ nameEn, ...draft }: TDraft) => ({
  ...draft,
  ...(nameEn?.trim() && { nameEn }),
});

/** Answers with the id of the new condition. */
export const addCondition = async (
  draft: ConditionDraft,
  header: { readonly 'idempotency-key': string },
): Promise<number> =>
  bodyOf(await shopApi.POST('/api/v1/admin/condition-nodes', { body: withoutEmptyName(draft), params: { header } })).id;

export const changeCondition = async (nodeId: number, change: ConditionChange): Promise<void> => {
  assertDone(await shopApi.PATCH(PATH, { params: { path: { nodeId } }, body: withoutEmptyName(change) }));
};

export const removeCondition = async ({ id, version }: ConditionNode): Promise<void> => {
  assertDone(await shopApi.DELETE(PATH, { params: { path: { nodeId: id }, query: { expectedVersion: version } } }));
};
