import { differences } from './differences.ts';
import { isObject } from './is-object.ts';

/** Names of today's shop that the new server says better. Amounts only gain `Vnd`, which needs no entry. */
const RENAMED: Readonly<Record<string, readonly string[]>> = {
  refundToSource: ['isRefundedToSource'],
  prepayments: ['transfers'],
  items: ['lines'],
  estimate: ['balance'],
  startDate: ['startsAt'],
  expirationDate: ['expiresAt'],
  requiresClaim: ['isClaimRequired'],
  profitGuard: ['isProfitGuarded'],
  personal: ['isPersonal'],
  verifiedAt: ['ownershipVerifiedAt'],
  doneToday: ['isDoneToday'],
  freeship: ['isFreeship'],
  adminNote: ['note', 'adminNote'],
  handoverVerified: ['isHandoverVerified'],
};

/** The name of a field in an answer of either server. */
export const nameIn = (answer: object, name: string): string | undefined =>
  [name, `${name}Vnd`, ...(RENAMED[name] ?? [])].find((candidate) => candidate in answer);

/** Money that PostgreSQL gave today's shop as text is a number in the new server. */
const asNumber = (value: unknown, name: string): unknown =>
  name.endsWith('Vnd') && typeof value === 'string' && /^-?\d+$/.test(value) ? Number(value) : value;

/** Ids are counted within one answer, so their numbers depend on the values around them. */
const areBothIds = (today: unknown, answer: unknown): boolean =>
  [today, answer].every((value) => typeof value === 'string' && /^<\w+ \d+>$/.test(value));

/** The note a shop writes itself on money from payOS, and the prefix of its reference. */
const isOwnNote = (today: unknown, answer: unknown): boolean =>
  [today, answer].every((value) => typeof value === 'string' && /^(?:payOS verified|Verified) /.test(value)) ||
  (typeof today === 'string' && answer === `PAYOS-${today}`);

/** What today's shop writes as "none", the new server as nothing off. */
const isNoAmount = (today: unknown, answer: unknown): boolean => today === null && answer === 0;

/** A list on its own, or the only list in an object around it. */
const listIn = (value: unknown): unknown => {
  if (!isObject(value)) return value;
  const lists = Object.values(value).filter(Array.isArray);
  return lists.length === 1 ? lists[0] : value;
};

interface ISharedValues {
  readonly compared: number;
  readonly differences: readonly string[];
}

/** Compares every value that both servers name, under the name of today's shop. */
export const compareSharedValues = (today: unknown, answer: unknown, path = ''): ISharedValues => {
  const [expected, actual] =
    Array.isArray(today) === Array.isArray(answer) ? [today, answer] : [listIn(today), listIn(answer)];
  const inside = (parts: readonly ISharedValues[]): ISharedValues => ({
    compared: parts.reduce((sum, { compared }) => sum + compared, 0),
    differences: parts.flatMap((part) => part.differences),
  });
  if (Array.isArray(expected) && Array.isArray(actual)) {
    const { compared, differences: found } = inside(
      expected.slice(0, actual.length).map((item, index) => compareSharedValues(item, actual[index], `${path}[${index}]`)),
    );
    const isSameLength = expected.length === actual.length;
    return {
      compared: compared + 1,
      differences: isSameLength ? found : [`${path}: expected ${expected.length} items, got ${actual.length}`, ...found],
    };
  }
  if (isObject(expected) && isObject(actual)) {
    // A record inside its name: `{ user: { … } }`, `{ adjusted: [{ … }], requestKey }`.
    const records = Object.values(actual).flatMap((value: unknown) => {
      const inner: unknown = Array.isArray(value) && value.length === 1 ? value[0] : value;
      return isObject(inner) ? [inner] : [];
    });
    if (records.length === 1 && !Object.keys(expected).some((name) => nameIn(actual, name) !== undefined))
      return compareSharedValues(expected, records[0], path);
    return inside(
      Object.entries(expected).flatMap(([name, value]) => {
        const target = nameIn(actual, name);
        if (target === undefined || (target.endsWith('Vnd') && isNoAmount(value, actual[target]))) return [];
        return [compareSharedValues(asNumber(value, target), actual[target], path ? `${path}.${name}` : name)];
      }),
    );
  }
  return { compared: 1, differences: areBothIds(expected, actual) || isOwnNote(expected, actual) ? [] : differences(expected, actual, path) };
};
