import { describe, expect, it } from 'vitest';
import { destinationsOf, findDestination, menuOf } from '../src/features/shell/utils/navigation';

describe('the menu of the admin site', () => {
  it('opens for staff only what they open today', () => {
    expect(destinationsOf('STAFF').map(({ path }) => path)).toEqual([
      '/dashboard',
      '/products',
      '/stock',
      '/orders',
      '/returns',
      '/contacts',
      '/reservations',
      '/shipping/print',
    ]);
  });

  it('leaves out the groups and lists without a page for staff', () => {
    const menu = menuOf('STAFF', '/orders');
    expect(menu.map(({ key }) => key)).toEqual(['overview', 'operations']);
    expect(menu.flatMap(({ items }) => items.map(({ label }) => label))).not.toContain('Định giá và voucher');
  });

  it('has each address and each key once for an admin', () => {
    const paths = destinationsOf('ADMIN').map(({ path }) => path);
    expect(new Set(paths).size).toBe(paths.length);
    const keys = menuOf('ADMIN', undefined).flatMap(({ items }) =>
      items.flatMap(({ key, children = [] }) => [key, ...children.map((child) => child.key)]),
    );
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('marks the page an address belongs to, the longest one', () => {
    expect(findDestination('/orders/12')?.path).toBe('/orders');
    expect(findDestination('/products/report')?.path).toBe('/products/report');
    expect(findDestination('/shipping/print/3')?.path).toBe('/shipping/print');
    expect(findDestination('/agent/threads/t1')?.path).toBe('/agent/inbox');
    expect(findDestination('/ordersx')).toBeUndefined();
    const active = menuOf('ADMIN', '/products/report')
      .flatMap(({ items }) => items.flatMap(({ children = [] }) => children))
      .filter(({ isActive }) => isActive);
    expect(active.map(({ href }) => href)).toEqual(['/products/report']);
  });
});
