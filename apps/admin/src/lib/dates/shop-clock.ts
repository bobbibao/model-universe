const VIETNAM_OFFSET_MS = 7 * 3_600_000;

/** `YYYY-MM-DDTHH:mm` on the clock of the shop. */
export const shopClock = (instant: string | Date): string =>
  new Date(new Date(instant).getTime() + VIETNAM_OFFSET_MS).toISOString().slice(0, 'YYYY-MM-DDTHH:mm'.length);

/** The moment such a clock shows. */
export const instantOf = (clock: string): string => new Date(`${clock}:00+07:00`).toISOString();
