import { createHmac } from 'node:crypto';

type Fields = Record<string, unknown>;

const sorted = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(sorted);
  if (typeof value !== 'object' || value === null) return value;
  return Object.fromEntries(
    Object.entries(value)
      .toSorted(([left], [right]) => (left < right ? -1 : 1))
      .map(([key, field]) => [key, sorted(field)]),
  );
};

/** The `x-signature` of payOS payouts: HMAC-SHA256 of the sorted, URL-encoded fields. */
export const signPayouts = (data: Fields, checksumKey: string): string => {
  const text = Object.entries(sorted(data) as Fields)
    .map(([key, field]) => {
      const written = typeof field === 'object' && field !== null ? JSON.stringify(field) : (field ?? '');
      return `${encodeURIComponent(key)}=${encodeURIComponent(written as string | number)}`;
    })
    .join('&');
  return createHmac('sha256', checksumKey).update(text).digest('hex');
};
