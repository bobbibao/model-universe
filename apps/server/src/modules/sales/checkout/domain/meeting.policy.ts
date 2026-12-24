import { InvalidRequestError } from '#common/domain/errors.js';

export const MEETING_SLOTS = ['09-12', '12-15', '15-18', '18-21'] as const;
type MeetingSlot = (typeof MEETING_SLOTS)[number];

const MAX_DAYS_AHEAD = 60;
const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const VIETNAM_OFFSET_HOURS = 7;

/** When the customer wants to collect the order at the shop. */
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

const slotStart = (date: string, slot: MeetingSlot): Date =>
  new Date(Date.parse(`${date}T${slot.slice(0, 2)}:00:00Z`) - VIETNAM_OFFSET_HOURS * HOUR_MS);

export const assertMeetingPossible = ({ date, slot }: IMeetingWish, { leadHours }: IMeetingPlace, now: Date): void => {
  const refuse = (message: string) => new InvalidRequestError(message, { reason: 'MEETING_INVALID' });
  if (date < vietnamDate(now) || date > vietnamDate(new Date(now.getTime() + MAX_DAYS_AHEAD * DAY_MS)))
    throw refuse(`Choose a date from today up to ${MAX_DAYS_AHEAD} days ahead.`);
  if (slotStart(date, slot).getTime() < now.getTime() + leadHours * HOUR_MS)
    throw refuse(`Choose a time at least ${leadHours} hours from now, so that the shop can prepare the model.`);
};

/** The meeting of a new order: the shop still has to confirm it. The fields of today's orders. */
export const requestedMeeting = (wish: IMeetingWish, place: IMeetingPlace, customerUserId: number, now: Date) => {
  const requested = { address: place.address, city: place.city, ...wish };
  return {
    status: 'WAITING_FOR_APPOINTMENT',
    requested,
    changeRequest: null,
    confirmedAddress: null,
    confirmedAt: null,
    confirmedByUserId: null,
    handoverAt: null,
    handoverByUserId: null,
    history: [{ at: now.toISOString(), actorUserId: customerUserId, action: 'requested', details: requested }],
  };
};
