import { describe, expect, it } from 'vitest';
import { conditionPath, itemTypeOf } from '#modules/catalog/products/domain/condition-tree.js';

const node = (id: number, parentId: number | null, nameVi: string) => [id, { id, parentId, nameVi }] as const;

describe('item type', () => {
  it.each(['preowned', 'incomplete', 'defective'])('reads an older %s product as 2hand', (condition) => {
    expect(itemTypeOf({ condition, modelFamilyId: null, itemTypeKey: 'new' })).toBe('preowned');
  });

  it('uses the reviewed type once the product has a model family', () => {
    expect(itemTypeOf({ condition: 'new', modelFamilyId: 1, itemTypeKey: 'preowned' })).toBe('preowned');
    expect(itemTypeOf({ condition: 'new', modelFamilyId: null, itemTypeKey: 'preowned' })).toBe('new');
  });
});

describe('condition path', () => {
  it('names the condition with everything above it', () => {
    const nodes = new Map([node(1, null, 'Hộp'), node(2, 1, 'Hộp bị hư'), node(3, 2, 'Móp hộp')]);
    expect(conditionPath(3, nodes)).toBe('Hộp / Hộp bị hư / Móp hộp');
    expect(conditionPath(9, nodes)).toBe('');
  });

  it('refuses a loop', () => {
    expect(() => conditionPath(1, new Map([node(1, 2, 'A'), node(2, 1, 'B')]))).toThrow('loop');
  });
});
