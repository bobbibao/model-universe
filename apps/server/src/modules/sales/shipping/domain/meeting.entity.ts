import { randomInt } from 'node:crypto';
import { type IMeetingPlace, type IMeetingWish, MEETING_MAX_DAYS_AHEAD, meetingProblem } from '@mu/domain';
import { ConflictError, InvalidRequestError } from '#common/domain/errors.js';

const HOUR_MS = 3_600_000;
/** Always six digits. */
const LOWEST_CODE = 100_000;
const HIGHEST_CODE = 999_999;

interface IRequestedMeeting extends IMeetingWish {
  readonly address: string;
  readonly city: string;
}

type MeetingStatus =
  'WAITING_FOR_APPOINTMENT' | 'CHANGE_REQUESTED' | 'APPOINTMENT_CONFIRMED' | 'COMPLETED' | 'NOT_HELD';
type MeetingAction = 'requested' | 'change_requested' | 'confirmed' | 'not_held' | 'handover';

/** The visit of a customer who collects the order. Orders keep it as JSON, so its times are ISO texts. */
export interface IMeeting {
  readonly status: MeetingStatus;
  readonly requested: IRequestedMeeting;
  /** The latest other time the customer asked for; it counts only when the shop confirms it. */
  readonly changeRequest: IRequestedMeeting | null;
  readonly confirmedAddress: string | null;
  /** The time of the appointment. */
  readonly confirmedAt: string | null;
  readonly confirmedByUserId: number | null;
  readonly handoverAt: string | null;
  readonly handoverByUserId: number | null;
  readonly history: readonly {
    readonly at: string;
    readonly actorUserId: number;
    readonly action: MeetingAction;
    readonly details: object;
  }[];
}

/** Orders keep the visit as they got it from here. */
export const isMeeting = (value: object): value is IMeeting => 'status' in value && 'history' in value;

export const assertMeetingPossible = (wish: IMeetingWish, leadHours: number, now: Date): void => {
  const problem = meetingProblem(wish, leadHours, now);
  if (problem === null) return;
  const message =
    problem === 'day'
      ? `Choose a date from today up to ${MEETING_MAX_DAYS_AHEAD} days ahead.`
      : `Choose a time at least ${leadHours} hours from now, so that the shop can prepare the model.`;
  throw new InvalidRequestError(message, { reason: 'MEETING_INVALID' });
};

/** The customer shows it when they collect the goods. */
export const newHandoverCode = (): string => String(randomInt(LOWEST_CODE, HIGHEST_CODE + 1));

export class Meeting {
  private constructor(private current: IMeeting) {}

  /** Of a new order: the shop still has to confirm it. */
  static request(
    wish: IMeetingWish,
    { address, city }: Pick<IMeetingPlace, 'address' | 'city'>,
    customerUserId: number,
    now: Date,
  ): Meeting {
    const requested = { address, city, ...wish };
    return new Meeting({
      status: 'WAITING_FOR_APPOINTMENT',
      requested,
      changeRequest: null,
      confirmedAddress: null,
      confirmedAt: null,
      confirmedByUserId: null,
      handoverAt: null,
      handoverByUserId: null,
      history: [{ at: now.toISOString(), actorUserId: customerUserId, action: 'requested', details: requested }],
    });
  }

  static restore(meeting: IMeeting): Meeting {
    return new Meeting(meeting);
  }

  get props(): IMeeting {
    return this.current;
  }

  /** The customer comes to the shop, so only the day and the time change. */
  requestChange(wish: IMeetingWish, leadHours: number, customerUserId: number, now: Date): void {
    if (this.current.status === 'COMPLETED' || this.current.status === 'NOT_HELD')
      throw new ConflictError('The visit can no longer be changed.', { reason: 'MEETING_CLOSED' });
    assertMeetingPossible(wish, leadHours, now);
    const { address, city } = this.current.requested;
    const changeRequest = { address, city, ...wish };
    this.record({ status: 'CHANGE_REQUESTED', changeRequest }, customerUserId, 'change_requested', changeRequest, now);
  }

  /** Also after a visit that did not take place: the shop agreed on another one. */
  confirm(address: string, appointment: Date, staffUserId: number, now: Date): void {
    this.requireNotCompleted();
    if (appointment.getTime() < now.getTime() - HOUR_MS)
      throw new InvalidRequestError('Choose a time that is not over.', { reason: 'MEETING_INVALID' });
    const at = appointment.toISOString();
    const confirmed = { confirmedAddress: address, confirmedAt: at, confirmedByUserId: staffUserId };
    const details = { address, at, acceptedChange: this.current.changeRequest };
    this.record(
      { status: 'APPOINTMENT_CONFIRMED', changeRequest: null, ...confirmed },
      staffUserId,
      'confirmed',
      details,
      now,
    );
  }

  /** The order stays as it is: staff agree on another time or cancel it. */
  miss(reason: string, staffUserId: number, now: Date): void {
    this.requireNotCompleted();
    this.record({ status: 'NOT_HELD' }, staffUserId, 'not_held', { reason }, now);
  }

  requireConfirmed(): void {
    if (this.current.status !== 'APPOINTMENT_CONFIRMED')
      throw new ConflictError('Confirm the appointment before the handover.', { reason: 'MEETING_NOT_CONFIRMED' });
  }

  complete(money: { readonly balanceVnd: number; readonly paymentMethod: string }, staffUserId: number, now: Date) {
    this.requireConfirmed();
    const handover = { handoverAt: now.toISOString(), handoverByUserId: staffUserId };
    this.record({ status: 'COMPLETED', ...handover }, staffUserId, 'handover', money, now);
  }

  private requireNotCompleted(): void {
    if (this.current.status === 'COMPLETED')
      throw new ConflictError('The order was handed over already.', { reason: 'MEETING_CLOSED' });
  }

  private record(
    change: Partial<IMeeting>,
    actorUserId: number,
    action: MeetingAction,
    details: object,
    now: Date,
  ): void {
    const entry = { at: now.toISOString(), actorUserId, action, details };
    this.current = { ...this.current, ...change, history: [...this.current.history, entry] };
  }
}
