/** Longer than a check may take, so that the check tells the owner. */
const TIMEOUT_MS = 12_000;

/** A request that always ends, so that the process can end too. */
export const ask = (url: string, init?: RequestInit): Promise<Response> =>
  fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
