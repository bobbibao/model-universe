const VIETNAM_OFFSET_MS = 7 * 3_600_000;

/** `YYYY-MM-DDTHH:mm` on the clock of the shop, and back. */
export const shopClock = (instant: string): string =>
  new Date(Date.parse(instant) + VIETNAM_OFFSET_MS).toISOString().slice(0, 16);
export const instantOf = (clock: string): string => new Date(`${clock}:00+07:00`).toISOString();
