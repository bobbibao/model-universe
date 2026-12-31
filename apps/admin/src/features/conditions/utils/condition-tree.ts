import type { operations } from '@mu/api-client';
import { conditionPath } from '@mu/domain';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';

export type ConditionNode =
  operations['AdminConditionTreeController_list_v1']['responses'][200]['content']['application/json'][number];

export type ItemType = ConditionNode['itemTypes'][number];

export const ITEM_TYPE_LABELS: Readonly<Record<ItemType, string>> = { new: 'Hàng mới', preowned: 'Đã qua sử dụng' };

export const ITEM_TYPE_OPTIONS: readonly { readonly value: ItemType; readonly label: string }[] = [
  { value: 'new', label: ITEM_TYPE_LABELS.new },
  { value: 'preowned', label: ITEM_TYPE_LABELS.preowned },
];

export const loadConditionNodes = async (): Promise<readonly ConditionNode[]> =>
  bodyOf(await shopApi.GET('/api/v1/admin/condition-nodes'));

/** "Khớp / Lỏng / Tay trái" */
export const pathLabel = (id: number, nodes: readonly ConditionNode[]): string =>
  conditionPath(id, nodes)
    .map(({ nameVi }) => nameVi)
    .toReversed()
    .join(' / ');

export interface ITreeRow {
  readonly node: ConditionNode;
  readonly depth: number;
  readonly hasChildren: boolean;
}

/** The tree as lines from top to bottom, without what is below a closed branch. */
export const treeRows = (nodes: readonly ConditionNode[], openIds: ReadonlySet<number>): readonly ITreeRow[] => {
  const below = (parentId: number | null, depth: number): readonly ITreeRow[] =>
    nodes
      .filter((node) => node.parentId === parentId)
      .flatMap((node) => [
        { node, depth, hasChildren: nodes.some((child) => child.parentId === node.id) },
        ...(openIds.has(node.id) ? below(node.id, depth + 1) : []),
      ]);
  return below(null, 0);
};

/** The conditions whose path holds the text; upper case does not matter. */
export const searchRows = (nodes: readonly ConditionNode[], text: string): readonly ITreeRow[] => {
  const wanted = text.trim().toLocaleLowerCase('vi');
  return nodes
    .filter(({ id }) => pathLabel(id, nodes).toLocaleLowerCase('vi').includes(wanted))
    .map((node) => ({ node, depth: 0, hasChildren: false }));
};
