import type { operations } from '@mu/api-client';
import { bodyOf } from '../../lib/api-answer';
import { shopApi } from '../../lib/shop-api';

export type ConditionNode =
  operations['AdminConditionTreeController_list_v1']['responses'][200]['content']['application/json'][number];

export type ItemType = ConditionNode['itemTypes'][number];

export const ITEM_TYPE_LABELS: Readonly<Record<ItemType, string>> = { new: 'New', preowned: '2hand' };

export const ITEM_TYPE_OPTIONS: readonly { readonly value: ItemType; readonly label: string }[] = [
  { value: 'new', label: ITEM_TYPE_LABELS.new },
  { value: 'preowned', label: ITEM_TYPE_LABELS.preowned },
];

export const loadConditionNodes = async (): Promise<readonly ConditionNode[]> =>
  bodyOf(await shopApi.GET('/api/v1/admin/condition-nodes'));

/** The node and those above it, from the node up. */
const pathOf = (id: number, nodes: readonly ConditionNode[]): readonly ConditionNode[] => {
  const path: ConditionNode[] = [];
  let node = nodes.find((candidate) => candidate.id === id);
  while (node && !path.includes(node)) {
    path.push(node);
    const { parentId } = node;
    node = nodes.find((candidate) => candidate.id === parentId);
  }
  return path;
};

export const isInBranch = (id: number, branchId: number, nodes: readonly ConditionNode[]): boolean =>
  pathOf(id, nodes).some((node) => node.id === branchId);

/** "Khớp / Lỏng / Tay trái" */
export const pathLabel = (id: number, nodes: readonly ConditionNode[]): string =>
  pathOf(id, nodes)
    .map(({ nameVi }) => nameVi)
    .toReversed()
    .join(' / ');

/** What may be chosen for this item type, and what the product has already even when it is retired now. */
export const choicesFor = (
  itemType: ItemType,
  chosenIds: readonly number[],
  nodes: readonly ConditionNode[],
): readonly ConditionNode[] =>
  nodes.filter(
    ({ id }) =>
      chosenIds.some((chosenId) => isInBranch(chosenId, id, nodes)) ||
      pathOf(id, nodes).every(({ isActive, itemTypes }) => isActive && itemTypes.includes(itemType)),
  );

/** A more exact condition replaces the broader one above it, and a group with one choice drops the other branches. */
export const toggleCondition = (
  id: number,
  chosenIds: readonly number[],
  nodes: readonly ConditionNode[],
): readonly number[] => {
  if (chosenIds.includes(id)) return chosenIds.filter((chosenId) => chosenId !== id);
  const path = pathOf(id, nodes);
  const excludes = (chosenId: number): boolean => {
    if (isInBranch(chosenId, id, nodes) || path.some((node) => node.id === chosenId)) return true;
    const other = pathOf(chosenId, nodes);
    return path.some((node, index) => {
      const otherIndex = other.indexOf(node);
      return node.selectionMode === 'single' && otherIndex > 0 && other[otherIndex - 1] !== path[index - 1];
    });
  };
  return [...chosenIds.filter((chosenId) => !excludes(chosenId)), id].toSorted((a, b) => a - b);
};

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
