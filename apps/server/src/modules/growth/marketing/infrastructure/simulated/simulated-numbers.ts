import { createHash } from 'node:crypto';
import { addDays } from '#common/domain/business-day.js';

/** A number from 0 to 999 that is always the same for the same words. */
export const roll = (...parts: readonly string[]): number =>
  createHash('sha256').update(parts.join('|')).digest().readUInt32BE(0) % 1000;

/** Both included. */
export const daysBetween = (since: string, until: string): string[] => {
  const days: string[] = [];
  for (let day = since; day <= until; day = addDays(day, 1)) days.push(day);
  return days;
};
