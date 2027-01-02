import { expect, it } from 'vitest';
import { nameWithout } from '../src/features/parts/utils/part-name';

it('takes the words of the category out of the name of a part', () => {
  expect(nameWithout('Áo choàng Lữ Bố', 'Phụ kiện › Áo Choàng')).toBe('Lữ Bố');
  expect(nameWithout('Kiếm Destiny', '')).toBe('Kiếm Destiny');
});
