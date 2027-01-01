/** When a customer can collect an order at the shop. */
export const MEETING_SLOTS = ['09-12', '12-15', '15-18', '18-21'] as const;
export type MeetingSlot = (typeof MEETING_SLOTS)[number];
export const MEETING_MAX_DAYS_AHEAD = 60;

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const VIETNAM_OFFSET_HOURS = 7;

export interface IMeetingWish {
  /** YYYY-MM-DD in Vietnam. */
  readonly date: string;
  readonly slot: MeetingSlot;
  readonly note: string | null;
}

export interface IMeetingPlace {
  readonly address: string;
  readonly city: string;
  /** The shop needs this long to prepare a model. */
  readonly leadHours: number;
}

const vietnamDate = (instant: Date): string =>
  new Date(instant.getTime() + VIETNAM_OFFSET_HOURS * HOUR_MS).toISOString().slice(0, 10);

const slotStart = (date: string, slot: MeetingSlot): number =>
  Date.parse(`${date}T${slot.slice(0, 2)}:00:00Z`) - VIETNAM_OFFSET_HOURS * HOUR_MS;

/** Why a customer cannot come then: the day is over or too far ahead, or the shop has no time to prepare. */
export const meetingProblem = (
  { date, slot }: Pick<IMeetingWish, 'date' | 'slot'>,
  leadHours: number,
  now: Date,
): 'day' | 'too_soon' | null => {
  const latest = new Date(now.getTime() + MEETING_MAX_DAYS_AHEAD * DAY_MS);
  if (date < vietnamDate(now) || date > vietnamDate(latest)) return 'day';
  return slotStart(date, slot) < now.getTime() + leadHours * HOUR_MS ? 'too_soon' : null;
};
