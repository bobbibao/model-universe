import { expect, it } from 'vitest';
import { assertMeetingPossible, type IMeetingWish } from '#modules/sales/checkout/domain/meeting.policy.js';

/** 10:00 on 5 December in Vietnam. */
const now = new Date('2026-12-05T03:00:00Z');
const place = { address: '1 Lê Lợi', city: 'Đà Nẵng', leadHours: 24 };
const check = (date: string, slot: IMeetingWish['slot']) => () => {
  assertMeetingPossible({ date, slot, note: null }, place, now);
};

it.each([
  ['2026-12-06', '12-15'],
  ['2027-02-03', '18-21'],
] as const)('can be on %s at %s', (date, slot) => {
  expect(check(date, slot)).not.toThrow();
});

it.each([
  ['2026-12-04', '18-21'],
  ['2026-12-05', '18-21'],
  ['2026-12-06', '09-12'],
  ['2027-02-04', '09-12'],
] as const)('cannot be on %s at %s', (date, slot) => {
  expect(check(date, slot)).toThrow(expect.objectContaining({ reason: 'MEETING_INVALID' }));
});
