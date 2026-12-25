const MINUTE_MS = 60_000;
/** The wait after each failed attempt; after the last one a person has to look. */
const RETRY_MINUTES = [1, 5, 30, 120];
export const MAX_ATTEMPTS = RETRY_MINUTES.length + 1;
/** A worker that takes longer than this is gone, and another one sends the message. */
export const SENDING_MINUTES = 5;

/** When to try again after this many failed attempts; `null` for never. */
export const nextAttemptAt = (attempts: number, now: Date): Date | null => {
  const minutes = RETRY_MINUTES[attempts - 1];
  return minutes === undefined ? null : new Date(now.getTime() + minutes * MINUTE_MS);
};

/** Notices about the agent and the ads sent in one day; the admin site shows all of them. */
export const NOTICES_PER_DAY = 20;
