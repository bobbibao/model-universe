import { differences } from './differences.ts';
import { isObject } from './is-object.ts';

/** Names of today's shop that the new server says better. Amounts only gain `Vnd`, which needs no entry. */
const RENAMED: Readonly<Record<string, readonly string[]>> = {
  refundToSource: ['isRefundedToSource'],
  prepayments: ['transfers'],
  items: ['lines', 'rows'],
  operations: ['refunds'],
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

/** Ids are counted within one answer, so their numbers depend on the values around them; a secret is only a secret. */
const areBothIds = (today: unknown, answer: unknown): boolean =>
  [/^<\w+ \d+>$/, /^<(?:hash|token|uuid)>$/].some((kind) =>
    [today, answer].every((value) => typeof value === 'string' && kind.test(value)),
  );

/** The note a shop writes itself on money from payOS, and the prefix of its reference. */
const isOwnNote = (today: unknown, answer: unknown): boolean =>
  [today, answer].every((value) => typeof value === 'string' && /^(?:payOS verified|Verified) /.test(value)) ||
  (typeof today === 'string' && answer === `PAYOS-${today}`);

/** Today's shop names a month by its first day. */
const isSameMonth = (today: unknown, answer: unknown): boolean =>
  typeof answer === 'string' && /^\d{4}-\d{2}$/.test(answer) && today === `${answer}-01`;

/** What today's shop writes as "none", the new server as nothing off. */
const isNoAmount = (today: unknown, answer: unknown): boolean => today === null && answer === 0;

/** The cash of a courier: the new server lists it with the prepayments, today's shop does not show it. */
const OTHER_TRANSFERS = new Set<unknown>(['collection']);
const prepaymentsIn = (transfers: unknown): unknown =>
  Array.isArray(transfers)
    ? transfers.filter((transfer: unknown) => !isObject(transfer) || !OTHER_TRANSFERS.has(transfer.kind))
    : transfers;

/** Every list of the new server comes page by page, ten to a page unless the request says otherwise. */
const isPaged = (answer: unknown): boolean => isObject(answer) && answer.page === 1 && 'perPage' in answer;
const ABOUT_THE_PAGE = new Set(['perPage', 'totalPages', 'pages']);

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

interface IPlace {
  readonly path?: string;
  /** The object the answer is a part of. */
  readonly around?: unknown;
}

/** Compares every value that both servers name, under the name of today's shop. */
export const compareSharedValues = (
  today: unknown,
  answer: unknown,
  { path = '', around }: IPlace = {},
): ISharedValues => {
  const [expected, actual] =
    Array.isArray(today) === Array.isArray(answer) ? [today, answer] : [listIn(today), listIn(answer)];
  const inside = (parts: readonly ISharedValues[]): ISharedValues => ({
    compared: parts.reduce((sum, { compared }) => sum + compared, 0),
    differences: parts.flatMap((part) => part.differences),
  });
  if (Array.isArray(expected) && Array.isArray(actual)) {
    const { compared, differences: found } = inside(
      expected
        .slice(0, actual.length)
        .map((item, index) => compareSharedValues(item, actual[index], { path: `${path}[${index}]` })),
    );
    const isWhole = expected.length === actual.length || isPaged(around ?? answer);
    return {
      compared: compared + 1,
      differences: isWhole
        ? found
        : [
            `${path}: expected ${expected.length} items, got ${actual.length} ${JSON.stringify(actual.slice(expected.length))}`,
            ...found,
          ],
    };
  }
  // Nothing inside its name: `{ showroom: null }`.
  if (expected === null && isObject(actual) && Object.values(actual).every((value) => value === null))
    return { compared: 1, differences: [] };
  if (isObject(expected) && isObject(actual)) {
    // A record inside its name: `{ user: { … } }`, `{ adjusted: [{ … }], requestKey }`.
    const records = Object.values(actual).flatMap((value: unknown) => {
      const inner: unknown = Array.isArray(value) && value.length === 1 ? value[0] : value;
      return isObject(inner) ? [inner] : [];
    });
    if (records.length === 1 && !Object.keys(expected).some((name) => nameIn(actual, name) !== undefined))
      return compareSharedValues(expected, records[0], { path });
    return inside(
      Object.entries(expected).flatMap(([name, value]) => {
        const target = nameIn(actual, name);
        if (
          target === undefined ||
          ABOUT_THE_PAGE.has(name) ||
          (target.endsWith('Vnd') && isNoAmount(value, actual[target]))
        )
          return [];
        const found = name === 'prepayments' ? prepaymentsIn(actual[target]) : actual[target];
        return [
          compareSharedValues(asNumber(value, target), found, {
            path: path ? `${path}.${name}` : name,
            around: actual,
          }),
        ];
      }),
    );
  }
  return {
    compared: 1,
    differences:
      areBothIds(expected, actual) || isOwnNote(expected, actual) || isSameMonth(expected, actual)
        ? []
        : differences(expected, actual, path),
  };
};
