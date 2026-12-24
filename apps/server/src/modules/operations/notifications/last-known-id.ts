/** What a browser says when it connects again to a stream; anything else is no answer. */
export const lastKnownId = (lastEventId: string | undefined): number | undefined =>
  lastEventId !== undefined && /^\d{1,9}$/.test(lastEventId) ? Number(lastEventId) : undefined;
