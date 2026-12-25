import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  conditionPath,
  type IConditionNode,
  type ItemType,
  normalizeConditions,
} from '#modules/catalog/conditions/policies/condition-tree.policy.js';
import { conditionTree } from '#test/partners/trade-in/todays-shop.js';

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

const randomTree = fc
  .array(
    fc.record({
      parent: fc.nat(),
      isRoot: fc.boolean(),
      selectable: fc.boolean(),
      selectionMode: fc.constantFrom('multiple', 'single'),
      itemTypes: fc.constantFrom<ItemType[]>(['preowned'], ['new', 'preowned']),
      isActive: fc.boolean(),
    }),
    { minLength: 1, maxLength: 10 },
  )
  .map((items) =>
    items.map(({ parent, isRoot, ...rest }, index) =>
      node(index + 1, isRoot || index === 0 ? null : (parent % index) + 1, rest),
    ),
  );

const outcome = (work: () => number[]): number[] | 'refused' => {
  try {
    return work();
  } catch {
    return 'refused';
  }
};

describe('the conditions of a unit', () => {
  it('are accepted, refused and brought into one form as today', async () => {
    await fc.assert(
      fc.property(
        randomTree,
        fc.array(fc.integer({ min: 1, max: 11 }), { maxLength: 5 }),
        fc.constantFrom<ItemType>('new', 'preowned'),
        (nodes, chosen, itemType) => {
          expect(outcome(() => normalizeConditions(chosen, byId(nodes), itemType))).toEqual(
            outcome(() => conditionTree.normalizeSelection(chosen, nodes, itemType)),
          );
          for (const { id } of nodes)
            expect(conditionPath(id, byId(nodes))).toBe(conditionTree.conditionPath(id, nodes));
        },
      ),
      { numRuns: 1000 },
    );
  });
});
