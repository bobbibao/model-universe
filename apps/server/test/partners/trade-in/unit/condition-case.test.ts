import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  combinationKey,
  conditionPath,
  type IConditionNode,
  type ItemType,
  normalizeConditions,
} from '#modules/partners/trade-in/domain/condition-case.policy.js';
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

/** Box / Damaged box / Dented box, and a box that is missing instead. */
const BOX = [
  node(1, null, { selectable: false, selectionMode: 'single' }),
  node(2, 1),
  node(3, 2),
  node(4, 1),
  node(5, null, { isActive: false }),
];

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

  it('keep the specific defect instead of the broad one', () => {
    expect(normalizeConditions([3, 2, 3], byId(BOX), 'preowned')).toEqual([3]);
  });

  it.each([
    ['exclude each other', [3, 4]],
    ['a group', [1]],
    ['no longer used', [5]],
  ])('refuses choices that %s', (message, chosen) => {
    expect(() => normalizeConditions(chosen, byId(BOX), 'preowned')).toThrow(message);
  });

  it('identify the same product as in the catalog of today', () => {
    expect(combinationKey(7, 'preowned', [4, 2, 4])).toBe(
      'shop:7:preowned:f25ed8cd5464710aff6e5d655a575ac273cb9c19d696e53fa13de05db97454ca',
    );
    expect(combinationKey(7, 'new', [])).not.toBe(combinationKey(7, 'preowned', []));
  });
});
