export type ItemType = 'new' | 'preowned';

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
