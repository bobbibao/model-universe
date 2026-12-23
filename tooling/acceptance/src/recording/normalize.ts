const ID_KEY = /^id$|(?:Id|Ids|By)$/;
const MINUTE = 60_000;
/** Whole deadlines (30 minutes, 24 hours) stay visible; the seconds a run takes do not. */
const STEP = 30 * MINUTE;

const TEXT_RULES: readonly (readonly [RegExp, string])[] = [
  [/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '<uuid>'],
  [/\b[\w-]{8,}\.[\w-]{16,}(?:\.[\w-]{16,})?/g, '<token>'],
  [/\b[0-9a-f]{32,}\b/gi, '<hash>'],
  [/\bSIM[0-9A-F]{9}\b/g, '<waybill>'],
  // payOS order codes start with the time in seconds.
  [/\b1\d{13}\b/g, '<payment code>'],
  [/\((mã|ref\.) [A-Z0-9]+\)/g, '($1 <ref>)'],
  [/\bFT1\d{13}\b/g, '<bank reference>'],
  [/\bMU-[0-9A-F]{20}\b/g, '<voucher>'],
  [/^1[7-9]\d{11}$/, '<version>'],
  // Transfer memos and "#12" carry the number of an order, a checkout or a hold.
  [/\b(MUC|MU|GH)\d+\b/g, '$1<id>'],
  [/^(H)\d+$/, '$1<id>'],
  [/\b(checkout-session-)\d+\b/g, '$1<id>'],
  [/#\d+\b/g, '#<id>'],
  [/\b\d{1,2}:\d{2}(?::\d{2})?\b/g, '<time>'],
];
/** Links into the shop itself: /orders/12, ?order=12. */
const OWN_LINK = /(?:<shop>|^)\/\S*/g;
const TIMESTAMP = /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|\+00:00)/g;

const relative = (time: number, now: number): string => {
  const minutes = (Math.round((time - now) / STEP) * STEP) / MINUTE;
  if (minutes === 0) return '<now>';
  const sign = minutes < 0 ? '-' : '+';
  const size = Math.abs(minutes);
  return size % 1440 === 0
    ? `<now${sign}${size / 1440}d>`
    : size % 60 === 0
      ? `<now${sign}${size / 60}h>`
      : `<now${sign}${size}min>`;
};

interface IRecordedShop {
  readonly baseUrl: string;
  readonly startedAt: Date;
  readonly now: Date;
}

/**
 * Replaces what differs between two correct shops: ids (numbered in the order an answer names them), times since the
 * recording began, and random codes. Everything else, seeded dates included, must be equal.
 */
export const normalize = (value: unknown, { baseUrl, startedAt, now }: IRecordedShop): unknown => {
  const seen = new Map<string, Map<number, number>>();
  const id = (kind: string, value: number): string => {
    const known = seen.get(kind) ?? new Map<number, number>();
    seen.set(kind, known);
    if (!known.has(value)) known.set(value, known.size + 1);
    return `<${kind} ${known.get(value) ?? 0}>`;
  };
  const text = (raw: string): string => {
    const value = raw.replaceAll(baseUrl, '<shop>');
    // The address of a picture elsewhere is the same for every shop, digits included.
    if (/^https?:\/\/\S+\.(?:avif|gif|jpe?g|png|svg|webp)\b/.test(value)) return value;
    return TEXT_RULES.reduce(
      (result, [pattern, replacement]) => result.replace(pattern, replacement),
      value
        .replace(OWN_LINK, (link) => link.replaceAll(/(?<=[a-z]\/|\border=)\d+\b/g, '<id>'))
        .replace(TIMESTAMP, (found) => {
          const time = Date.parse(found);
          return time < startedAt.getTime() ? found.replace('T', ' at ') : relative(time, now.getTime());
        }),
    ).replaceAll(/(\d{4}-\d{2}-\d{2}) at <time>\S*/g, '$1');
  };

  const walk = (value: unknown, key: string): unknown => {
    // Whole, but not `...Key: value`, which the secret scan of the repository takes for a credential.
    if (key === 'catalogKey' && typeof value === 'string') return `<${value}>`;
    if (key === 'otp' && /^\d{6}$/.test(String(value))) return '<mailed code>';
    // Too short ones are part of a test; the others belong to one run.
    if (/password$/i.test(key) && String(value).length >= 8) return '<password>';
    if (typeof value === 'string')
      return ID_KEY.test(key) && /^\d+$/.test(value) ? id(key, Number(value)) : text(value);
    if (key === 'timestamp') return '<now>';
    // Counted by PostgreSQL's own CURRENT_TIMESTAMP, which no test can set.
    if (key === 'new30Days') return typeof value === 'number' ? '<number>' : value;
    if (typeof value === 'number')
      return ID_KEY.test(key) ? id(key, value) : /^1\d{13}$/.test(String(value)) ? '<payment code>' : value;
    if (Array.isArray(value)) return value.map((item) => walk(item, key));
    if (value !== null && typeof value === 'object')
      return Object.fromEntries(
        Object.entries(value)
          .sort(([a], [b]) => (a < b ? -1 : 1))
          .map(([name, item]) => [text(name), walk(item, name)]),
      );
    return value;
  };
  return walk(value, '');
};
