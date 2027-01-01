import { createHash } from 'node:crypto';
import { InvalidRequestError } from '#common/domain/errors.js';

export const ITEM_TYPES = ['new', 'preowned'] as const;
export type ItemType = (typeof ITEM_TYPES)[number];

/** A condition an admin defined, such as Box / Damaged box / Dented box. */
export interface IConditionNode {
  readonly id: number;
  readonly parentId: number | null;
  readonly nameVi: string;
  /** Groups are not selectable. */
  readonly selectable: boolean;
  /** `single`: choices from two branches below this node exclude each other. */
  readonly selectionMode: 'multiple' | 'single';
  readonly itemTypes: readonly ItemType[];
  readonly isActive: boolean;
}
export type ConditionNodes = ReadonlyMap<number, IConditionNode>;

const MAX_CONDITIONS = 100;
const invalidCondition = (message: string) => new InvalidRequestError(message, { reason: 'CONDITION_INVALID' });

/** The node and everything above it, the node first. */
export const pathOf = (id: number, nodes: ConditionNodes): IConditionNode[] => {
  const path: IConditionNode[] = [];
  for (let node = nodes.get(id); node; node = node.parentId === null ? undefined : nodes.get(node.parentId)) {
    if (path.includes(node)) throw new Error(`Condition ${id} is part of a loop.`);
    path.push(node);
  }
  return path;
};

export const isInBranch = (id: number, branchId: number, nodes: ConditionNodes): boolean =>
  pathOf(id, nodes).some((node) => node.id === branchId);

/** "Hộp / Hộp bị hư / Móp hộp". */
export const conditionPath = (id: number, nodes: ConditionNodes): string =>
  pathOf(id, nodes)
    .map(({ nameVi }) => nameVi)
    .reverse()
    .join(' / ');

/**
 * Checks the chosen conditions and brings them into the one form that identifies a product. What the product already
 * has stays allowed after the condition was retired.
 */
export const normalizeConditions = (
  chosen: readonly number[],
  nodes: ConditionNodes,
  itemType: ItemType,
  previous: readonly number[] = [],
): number[] => {
  if (chosen.length > MAX_CONDITIONS) throw invalidCondition(`Choose at most ${MAX_CONDITIONS} conditions.`);
  const ids = [...new Set(chosen)].sort((a, b) => a - b);
  const paths = new Map(ids.map((id) => [id, pathOf(id, nodes)]));
  for (const [id, path] of paths) {
    if (!path[0]?.selectable) throw invalidCondition('Choose a condition, not a group.');
    if (!previous.includes(id) && path.some(({ isActive, itemTypes }) => !isActive || !itemTypes.includes(itemType)))
      throw invalidCondition('This condition is no longer used or does not apply to this type of goods.');
  }
  // A specific defect takes the place of the broader one above it.
  const isAbove = (id: number) =>
    [...paths].some(([other, path]) => other !== id && path.some((node) => node.id === id));
  const leaves = ids.filter((id) => !isAbove(id));
  for (const group of nodes.values()) {
    if (group.selectionMode !== 'single') continue;
    const branches = new Set<number>();
    for (const id of leaves) {
      const path = paths.get(id) ?? [];
      const branch = path[path.indexOf(group) - 1];
      if (branch) branches.add(branch.id);
    }
    if (branches.size > 1) throw invalidCondition(`The choices in "${group.nameVi}" exclude each other.`);
  }
  return leaves;
};

export interface ICombination {
  /** The seller; `null` for the shop's own goods. */
  readonly partnerId: number | null;
  readonly modelFamilyId: number;
  readonly itemType: ItemType;
  readonly conditionNodeIds: readonly number[];
}

/** What identifies a product: its seller and model, new or used, and its conditions. The key of today's catalog. */
export const combinationKey = ({ partnerId, modelFamilyId, itemType, conditionNodeIds }: ICombination): string => {
  const ids = [...new Set(conditionNodeIds)].sort((a, b) => a - b);
  const owner = partnerId === null ? 'shop' : `partner-${partnerId}`;
  return `${owner}:${modelFamilyId}:${itemType}:${createHash('sha256').update(JSON.stringify(ids)).digest('hex')}`;
};
