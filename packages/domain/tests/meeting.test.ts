import { expect, it } from 'vitest';
import { meetingProblem } from '../src/meeting.js';

/** 10:00 on 5 December in Vietnam. */
const now = new Date('2026-12-05T03:00:00Z');

it.each([
  ['2026-12-06', '12-15', null],
  ['2027-02-03', '18-21', null],
  ['2026-12-04', '18-21', 'day'],
  ['2027-02-04', '09-12', 'day'],
  ['2026-12-05', '18-21', 'too_soon'],
  ['2026-12-06', '09-12', 'too_soon'],
] as const)('a visit on %s at %s: %s', (date, slot, problem) => {
  expect(meetingProblem({ date, slot }, 24, now)).toBe(problem);
});
