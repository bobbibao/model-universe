// The conditions of a product hang below each other: "Khớp / Lỏng / Tay trái".

export interface IConditionNode {
  readonly id: number;
  readonly parentId: number | null;
  readonly isActive: boolean;
  readonly itemTypes: readonly string[];
  readonly selectionMode: 'multiple' | 'single';
}

/** The node and those above it, from the node up. */
export const conditionPath = <TNode extends IConditionNode>(id: number, nodes: readonly TNode[]): readonly TNode[] => {
  const path: TNode[] = [];
  let node = nodes.find((candidate) => candidate.id === id);
  while (node && !path.includes(node)) {
    path.push(node);
    const { parentId } = node;
    node = nodes.find((candidate) => candidate.id === parentId);
  }
  return path;
};

export const isInConditionBranch = (id: number, branchId: number, nodes: readonly IConditionNode[]): boolean =>
  conditionPath(id, nodes).some((node) => node.id === branchId);

/** What may be chosen for this item type, and what the product has already even when it is retired now. */
export const conditionChoices = <TNode extends IConditionNode>(
  itemType: string,
  chosenIds: readonly number[],
  nodes: readonly TNode[],
): readonly TNode[] =>
  nodes.filter(
    ({ id }) =>
      chosenIds.some((chosenId) => isInConditionBranch(chosenId, id, nodes)) ||
      conditionPath(id, nodes).every(({ isActive, itemTypes }) => isActive && itemTypes.includes(itemType)),
  );

/** A more exact condition replaces the broader one above it, and a group with one choice drops the other branches. */
export const toggleCondition = (
  id: number,
  chosenIds: readonly number[],
  nodes: readonly IConditionNode[],
): readonly number[] => {
  if (chosenIds.includes(id)) return chosenIds.filter((chosenId) => chosenId !== id);
  const path = conditionPath(id, nodes);
  const excludes = (chosenId: number): boolean => {
    if (isInConditionBranch(chosenId, id, nodes) || path.some((node) => node.id === chosenId)) return true;
    const other = conditionPath(chosenId, nodes);
    return path.some((node, index) => {
      const otherIndex = other.indexOf(node);
      return node.selectionMode === 'single' && otherIndex > 0 && other[otherIndex - 1] !== path[index - 1];
    });
  };
  return [...chosenIds.filter((chosenId) => !excludes(chosenId)), id].toSorted((a, b) => a - b);
};
