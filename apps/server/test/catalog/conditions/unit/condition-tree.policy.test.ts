import { describe, expect, it } from 'vitest';
import {
  combinationKey,
  conditionPath,
  type IConditionNode,
  normalizeConditions,
} from '#modules/catalog/conditions/policies/condition-tree.policy.js';

const node = (id: number, parentId: number | null, changed: Partial<IConditionNode> = {}): IConditionNode => ({
  id,
  parentId,
  nameVi: `Tình trạng ${id}`,
  selectable: true,
  selectionMode: 'multiple',
  itemTypes: ['preowned'],
  isActive: true,
  ...changed,
});
const byId = (nodes: readonly IConditionNode[]) => new Map(nodes.map((item) => [item.id, item]));

/** Box / Damaged box / Dented box, and a box that is missing instead. */
const BOX = byId([
  node(1, null, { nameVi: 'Hộp', selectable: false, selectionMode: 'single' }),
  node(2, 1, { nameVi: 'Hộp bị hư' }),
  node(3, 2, { nameVi: 'Móp hộp' }),
  node(4, 1),
  node(5, null, { isActive: false }),
  node(6, 5),
]);

describe('condition path', () => {
  it('names the condition with everything above it', () => {
    expect(conditionPath(3, BOX)).toBe('Hộp / Hộp bị hư / Móp hộp');
    expect(conditionPath(9, BOX)).toBe('');
  });

  it('refuses a loop', () => {
    expect(() => conditionPath(1, byId([node(1, 2), node(2, 1)]))).toThrow('loop');
  });
});

describe('the conditions of a unit', () => {
  it('keep the specific defect instead of the broad one', () => {
    expect(normalizeConditions([3, 2, 3], BOX, 'preowned')).toEqual([3]);
  });

  it.each([
    ['exclude each other', [3, 4]],
    ['a group', [1]],
    ['a group', [99]],
    ['no longer used', [5]],
    ['no longer used', [6]],
    ['at most 100', Array.from({ length: 101 }, () => 3)],
  ])('refuses choices that are %s: %j', (message, chosen) => {
    expect(() => normalizeConditions(chosen, BOX, 'preowned')).toThrow(message);
  });

  it('apply to the types of goods they are for', () => {
    expect(() => normalizeConditions([3], BOX, 'new')).toThrow('does not apply');
  });

  it('stay on a product after they were retired', () => {
    expect(normalizeConditions([6, 3], BOX, 'preowned', [6])).toEqual([3, 6]);
  });
});

it('identifies the same product as the catalog of today', () => {
  const combination = { partnerId: null, modelFamilyId: 7, itemType: 'preowned', conditionNodeIds: [4, 2, 4] } as const;
  const hash = 'f25ed8cd5464710aff6e5d655a575ac273cb9c19d696e53fa13de05db97454ca';
  expect(combinationKey(combination)).toBe(`shop:7:preowned:${hash}`);
  expect(combinationKey({ ...combination, partnerId: 3 })).toBe(`partner-3:7:preowned:${hash}`);
});
