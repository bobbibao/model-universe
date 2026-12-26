import { expect, it } from 'vitest';
import { slugify } from '../src/index.js';

it.each([
  ['Mô hình lắp ráp', 'mo-hinh-lap-rap'],
  ['Đồ chơi Gundam 1/144 · Đỏ', 'do-choi-gundam-1-144-do'],
  [' — Bản A! ', 'ban-a'],
  ['★', ''],
])('writes %j as %j', (text, slug) => {
  expect(slugify(text)).toBe(slug);
});
