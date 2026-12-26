import type { IMeetingWish } from '@mu/domain';
import { describe, expect, it } from 'vitest';
import { Meeting } from '#modules/sales/shipping/domain/meetings/meeting.entity.js';

/** 10:00 on 5 December in Vietnam. */
const now = new Date('2026-12-05T03:00:00Z');
const APPOINTMENT = new Date('2026-12-07T05:00:00Z');
const wish: IMeetingWish = { date: '2026-12-07', slot: '12-15', note: null };
const requested = () => Meeting.request(wish, { address: '1 Lê Lợi', city: 'Đà Nẵng', leadHours: 24 }, 1, now);
const confirmed = () => {
  const meeting = requested();
  meeting.confirm('1 Lê Lợi', APPOINTMENT, 9, now);
  return meeting;
};
const refusal = (reason: string) => expect.objectContaining({ reason }) as Error;

describe('the visit of a customer', () => {
  it('waits for the shop, which may accept another time', () => {
    const meeting = requested();
    meeting.requestChange({ ...wish, date: '2026-12-08' }, 24, 1, now);
    expect(meeting.props).toMatchObject({
      status: 'CHANGE_REQUESTED',
      requested: { date: '2026-12-07' },
      changeRequest: { date: '2026-12-08', address: '1 Lê Lợi' },
    });
    meeting.confirm('1 Lê Lợi', APPOINTMENT, 9, now);
    expect(meeting.props).toMatchObject({
      status: 'APPOINTMENT_CONFIRMED',
      changeRequest: null,
      confirmedAt: APPOINTMENT.toISOString(),
      confirmedByUserId: 9,
    });
    expect(meeting.props.history.map(({ action }) => action)).toEqual(['requested', 'change_requested', 'confirmed']);
  });

  it('needs a new confirmation after the customer asked for a change or did not come', () => {
    const changed = confirmed();
    changed.requestChange(wish, 24, 1, now);
    const missed = confirmed();
    missed.miss('Khách không đến', 9, now);
    for (const meeting of [requested(), changed, missed])
      expect(() => {
        meeting.complete({ balanceVnd: 0, paymentMethod: 'cash' }, 9, now);
      }).toThrow(refusal('MEETING_NOT_CONFIRMED'));
    expect(() => {
      missed.requestChange(wish, 24, 1, now);
    }).toThrow(refusal('MEETING_CLOSED'));
    missed.confirm('1 Lê Lợi', APPOINTMENT, 9, now);
    expect(missed.props.status).toBe('APPOINTMENT_CONFIRMED');
  });

  it('ends with the handover', () => {
    const meeting = confirmed();
    meeting.complete({ balanceVnd: 0, paymentMethod: 'cash' }, 9, now);
    expect(meeting.props).toMatchObject({ status: 'COMPLETED', handoverByUserId: 9 });
    expect(() => {
      meeting.confirm('1 Lê Lợi', APPOINTMENT, 9, now);
    }).toThrow(refusal('MEETING_CLOSED'));
    expect(() => {
      meeting.miss('Khách không đến', 9, now);
    }).toThrow(refusal('MEETING_CLOSED'));
  });

  it('cannot be confirmed for a time that is over', () => {
    expect(() => {
      requested().confirm('1 Lê Lợi', new Date('2026-12-05T01:00:00Z'), 9, now);
    }).toThrow(refusal('MEETING_INVALID'));
  });
});
