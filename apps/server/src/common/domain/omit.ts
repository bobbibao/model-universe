/** A copy without these properties: what a caller may see of a record that also holds internal ones. */
export const omit = <T extends object, K extends keyof T>(source: T, ...keys: readonly K[]): Omit<T, K> => {
  const copy = { ...source };
  for (const key of keys) Reflect.deleteProperty(copy, key);
  return copy;
};
