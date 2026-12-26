import { describe, expect, it } from 'vitest';
import { outcomeOf } from '#modules/operations/agent-gateway/domain/assistant/turn-outcome.policy.js';
import { visitorKeyOf } from '#modules/operations/agent-gateway/domain/assistant/visitor-key.js';

describe('what became of an answer', () => {
  it.each([
    ['Đơn MU12 của tôi đâu?', 'đơn mu12 của tôi đâu rồi', false, 'asked_again'],
    ['Đơn MU12 của tôi đâu?', 'Cảm ơn shop nhé', false, 'confirmed'],
    ['Đơn MU12 của tôi đâu?', 'Cho gặp nhân viên', true, 'handed_off'],
    ['???', '!!!', false, 'confirmed'],
  ] as const)('"%s", then "%s"', (before, next, isHandoff, outcome) => {
    expect(outcomeOf(before, next, isHandoff)).toBe(outcome);
  });
});

describe('the key of a visitor', () => {
  it('is the same for one person and says nothing about them', () => {
    const key = visitorKeyOf(null, '203.0.113.7', 'secret');
    expect(key).toMatch(/^[\da-f]{32}$/);
    expect(visitorKeyOf(null, '203.0.113.7', 'secret')).toBe(key);
    expect(visitorKeyOf(null, '203.0.113.7', 'other')).not.toBe(key);
    // A signed-in customer is the same person at every address.
    expect(visitorKeyOf(5, '203.0.113.7', 'secret')).toBe(visitorKeyOf(5, '203.0.113.8', 'secret'));
  });
});
