import { expect, it } from 'vitest';
import { wordsToFind } from '#modules/operations/agent-gateway/domain/assistant/search-words.policy.js';

it('looks for what tells one model from another', () => {
  for (const text of ['mô hình', 'Mô hình', 'mo hinh', 'mẫu kit', 'sản phẩm', '', undefined])
    expect(wordsToFind(text, false)).toBeUndefined();
  expect(wordsToFind('mô hình Ao Bing', false)).toBe('Ao Bing');
  expect(wordsToFind('kit MG Freedom', false)).toBe('MG Freedom');
  // Part of a word is not the word.
  expect(wordsToFind('Kitahara MNP-XH03', false)).toBe('Kitahara MNP-XH03');
});

it('leaves the condition to the filter, when there is one', () => {
  expect(wordsToFind('2hand', true)).toBeUndefined();
  expect(wordsToFind('Ao Bing đã qua sử dụng', true)).toBe('Ao Bing');
  expect(wordsToFind('New Mobile Report', false)).toBe('New Mobile Report');
});
