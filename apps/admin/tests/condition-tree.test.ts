import { conditionChoices, toggleCondition } from '@mu/domain';
import { describe, expect, it } from 'vitest';
import { pathLabel, searchRows, treeRows } from '../src/features/conditions/utils/condition-tree';
import { node } from './catalog-fixtures';

const NODES = [
  node(1, 'Khớp', { selectable: false }),
  node(2, 'Lỏng', { parentId: 1 }),
  node(3, 'Tay trái', { parentId: 2 }),
  node(4, 'Hộp', { selectable: false, selectionMode: 'single' }),
  node(5, 'Móp', { parentId: 4 }),
  node(6, 'Mất', { parentId: 4, itemTypes: ['preowned'] }),
  node(7, 'Ố vàng', { isActive: false }),
];

describe('the conditions of a product', () => {
  it('replaces a broad condition by the exact one below it, and the other way round', () => {
    expect(toggleCondition(3, [2, 5], NODES)).toEqual([3, 5]);
    expect(toggleCondition(2, [3], NODES)).toEqual([2]);
    expect(toggleCondition(3, [3], NODES)).toEqual([]);
  });

  it('keeps one branch of a group that allows only one', () => {
    expect(toggleCondition(6, [3, 5], NODES)).toEqual([3, 6]);
  });

  it('offers what fits the item type, and keeps showing what the product has', () => {
    expect(conditionChoices('new', [], NODES).map(({ id }) => id)).toEqual([1, 2, 3, 4, 5]);
    expect(conditionChoices('new', [7], NODES).map(({ id }) => id)).toContain(7);
  });

  it('lists a branch only when it is open, and finds a condition by its path', () => {
    expect(treeRows(NODES, new Set([1])).map(({ node: { id }, depth }) => [id, depth])).toEqual([
      [1, 0],
      [2, 1],
      [4, 0],
      [7, 0],
    ]);
    expect(pathLabel(3, NODES)).toBe('Khớp / Lỏng / Tay trái');
    expect(searchRows(NODES, 'KHỚP').map(({ node: { id } }) => id)).toEqual([1, 2, 3]);
  });
});
