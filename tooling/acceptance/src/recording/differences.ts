const isObject = (value: unknown): value is Readonly<Record<string, unknown>> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

const SHOWN = 120;

/** The part of a value around the first character that differs, since long texts mostly agree. */
const show = (value: unknown, other: unknown): string => {
  if (value === undefined) return 'nothing';
  const text = JSON.stringify(value);
  const otherText = other === undefined ? '' : JSON.stringify(other);
  let first = 0;
  while (first < text.length && text[first] === otherText[first]) first++;
  const from = Math.max(0, first - SHOWN / 4);
  return `${from > 0 ? '…' : ''}${text.slice(from, from + SHOWN)}${text.length > from + SHOWN ? '…' : ''}`;
};

/** Every place where two answers disagree, as `path: expected …, got …`. */
export const differences = (expected: unknown, actual: unknown, path = ''): string[] => {
  if (Array.isArray(expected) && Array.isArray(actual)) {
    const length =
      expected.length === actual.length ? [] : [`${path}: expected ${expected.length} items, got ${actual.length}`];
    return [
      ...length,
      ...expected
        .slice(0, actual.length)
        .flatMap((item, index) => differences(item, actual[index], `${path}[${index}]`)),
    ];
  }
  if (isObject(expected) && isObject(actual))
    return [...new Set([...Object.keys(expected), ...Object.keys(actual)])].flatMap((key) =>
      differences(expected[key], actual[key], path ? `${path}.${key}` : key),
    );
  return Object.is(expected, actual)
    ? []
    : [`${path}: expected ${show(expected, actual)}, got ${show(actual, expected)}`];
};
