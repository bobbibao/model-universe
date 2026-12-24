/** In the words of the agent (`apps/agent-service`, domain/customer/reflexes.py). */
export type TurnOutcome = 'confirmed' | 'asked_again' | 'handed_off';

/** So many of the words of two questions together are the same. */
const SAME_QUESTION = 0.6;

const wordsOf = (text: string): ReadonlySet<string> => new Set(text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []);

const isSameQuestion = (first: string, second: string): boolean => {
  const [a, b] = [wordsOf(first), wordsOf(second)];
  const together = new Set([...a, ...b]).size;
  return together > 0 && [...a].filter((word) => b.has(word)).length / together >= SAME_QUESTION;
};

/** What the next question of a customer says about the answer before it. */
export const outcomeOf = (before: string, next: string, isHandoff: boolean): TurnOutcome => {
  if (isHandoff) return 'handed_off';
  return isSameQuestion(before, next) ? 'asked_again' : 'confirmed';
};
