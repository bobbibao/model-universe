import { MEETING_MAX_DAYS_AHEAD, type MeetingSlot, meetingProblem } from '@mu/domain';

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
const VIETNAM_OFFSET_MS = 7 * HOUR_MS;

/** The day in Vietnam, where the shop is, whatever the clock of the device says. */
const shopDay = (at: number): string => new Date(at + VIETNAM_OFFSET_MS).toISOString().slice(0, 10);

export const meetingDays = (now: number): { readonly first: string; readonly last: string } => ({
  first: shopDay(now),
  last: shopDay(now + MEETING_MAX_DAYS_AHEAD * DAY_MS),
});

/** Whether the shop has the time to prepare the model; the server checks it again. */
export const isSlotPossible = (date: string, slot: MeetingSlot, leadHours: number, now: number): boolean =>
  date !== '' && meetingProblem({ date, slot }, leadHours, new Date(now)) === null;
