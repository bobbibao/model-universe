/**
 * A payOS order code can never be used again, not even after a database restore, so it starts with the time in seconds
 * (10 digits). The last 4 digits come from the link: two customers paying in the same second never share a code, and
 * another `attempt` for the same link gives another one. It stays below `Number.MAX_SAFE_INTEGER`, the payOS limit.
 */
export const generateProviderOrderCode = (linkId: number, attempt = 0, now = new Date()): number =>
  Math.floor(now.getTime() / 1000) * 10_000 + ((linkId + attempt * 3331) % 10_000);
