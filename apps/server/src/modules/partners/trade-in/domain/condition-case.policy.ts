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

/** The unit a request is priced as. Stored with the request, so later changes of the catalog never change its price. */
export interface IConditionCase {
  readonly modelFamilyId: number | null;
  readonly itemTypeKey: ItemType;
  readonly conditionNodeIds: readonly number[];
  readonly labels: readonly string[];
  /** Free text for a condition nobody defined yet; an admin decides about it. */
  readonly otherCondition: string;
  readonly productId: number | null;
  /** S of the matching product. */
  readonly salePriceVnd: number | null;
  /** When S was approved; `null`: no price of this case may be offered. */
  readonly approvedAt: string | null;
  readonly capturedAt: string;
}

export type ConditionCaseStatus = 'pending' | 'resolved' | 'needs_evidence' | 'rejected';

const MAX_CONDITIONS = 100;
const invalidCondition = (message: string) => new InvalidRequestError(message, { reason: 'CONDITION_INVALID' });

/** The node and everything above it, the node first. */
const pathOf = (id: number, nodes: ReadonlyMap<number, IConditionNode>): IConditionNode[] => {
  const path: IConditionNode[] = [];
  for (let node = nodes.get(id); node; node = node.parentId === null ? undefined : nodes.get(node.parentId)) {
    if (path.includes(node)) throw new Error(`Condition ${id} is part of a loop.`);
    path.push(node);
  }
  return path;
};

/** "Hộp / Hộp bị hư / Móp hộp". */
export const conditionPath = (id: number, nodes: ReadonlyMap<number, IConditionNode>): string =>
  pathOf(id, nodes)
    .map(({ nameVi }) => nameVi)
    .reverse()
    .join(' / ');

/** Checks the chosen conditions and brings them into the one form that identifies a product of the catalog. */
export const normalizeConditions = (
  chosen: readonly number[],
  nodes: ReadonlyMap<number, IConditionNode>,
  itemType: ItemType,
): number[] => {
  if (chosen.length > MAX_CONDITIONS) throw invalidCondition(`Choose at most ${MAX_CONDITIONS} conditions.`);
  const ids = [...new Set(chosen)].sort((a, b) => a - b);
  const paths = new Map(ids.map((id) => [id, pathOf(id, nodes)]));
  for (const path of paths.values()) {
    if (!path[0]?.selectable) throw invalidCondition('Choose a condition, not a group.');
    if (path.some(({ isActive, itemTypes }) => !isActive || !itemTypes.includes(itemType)))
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

/** What identifies a product of the shop: its model, new or used, and its conditions. The key of today's catalog. */
export const combinationKey = (
  modelFamilyId: number,
  itemType: ItemType,
  conditionNodeIds: readonly number[],
): string => {
  const ids = [...new Set(conditionNodeIds)].sort((a, b) => a - b);
  return `shop:${modelFamilyId}:${itemType}:${createHash('sha256').update(JSON.stringify(ids)).digest('hex')}`;
};
