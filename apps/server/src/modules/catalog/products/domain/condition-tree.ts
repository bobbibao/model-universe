export type ItemType = 'new' | 'preowned';

/** A condition an admin defined, such as Box / Damaged box / Dented box. */
export interface IConditionNode {
  readonly id: number;
  readonly parentId: number | null;
  readonly nameVi: string;
}

/** Older products have no model family yet; their own condition says what they are. */
export const itemTypeOf = ({
  modelFamilyId,
  itemTypeKey,
  condition,
}: {
  readonly modelFamilyId: number | null;
  readonly itemTypeKey: ItemType;
  readonly condition: string;
}): ItemType => {
  if (modelFamilyId !== null) return itemTypeKey;
  return condition === 'new' ? 'new' : 'preowned';
};

/** "Hộp / Hộp bị hư / Móp hộp". */
export const conditionPath = (id: number, nodes: ReadonlyMap<number, IConditionNode>): string => {
  const names: string[] = [];
  const seen = new Set<number>();
  for (let node = nodes.get(id); node; node = node.parentId === null ? undefined : nodes.get(node.parentId)) {
    if (seen.has(node.id)) throw new Error(`Condition ${id} is part of a loop.`);
    seen.add(node.id);
    names.unshift(node.nameVi);
  }
  return names.join(' / ');
};
