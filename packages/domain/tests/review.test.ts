import { describe, expect, it } from 'vitest';
import { reviewDeadline, reviewPoints, reviewWindowStart } from '../src/index.js';

describe('reviews of received products', () => {
  it('earn more with a photo or a video', () => {
    expect(reviewPoints(false)).toBe(15);
    expect(reviewPoints(true)).toBe(40);
  });

  it('are taken for 14 days after the delivery', () => {
    const deliveredAt = new Date('2026-12-01T09:00:00.000Z');
    const deadline = reviewDeadline(deliveredAt);
    expect(deadline.toISOString()).toBe('2026-12-15T09:00:00.000Z');
    expect(reviewWindowStart(deadline)).toEqual(deliveredAt);
  });
});
