import { expect, it } from 'vitest';
import { recordId } from '../src/lib/api/record-id';

it('reads the id of an address, and takes any other text for a page that does not exist', () => {
  expect(recordId('923')).toBe(923);
  for (const text of ['create', '0', '-1', '1.5', '12a', '99999999999', undefined])
    expect(() => recordId(text)).toThrow(expect.objectContaining({ status: 404 }) as Error);
});
