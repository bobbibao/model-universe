import { describe, expect, it } from 'vitest';
import { destinationsOf, findDestination, homeOf, mayOpenPath, menuOf } from '../src/features/shell/utils/navigation';

describe('the menu of the admin site', () => {
  it('opens for staff only what they open today', () => {
    expect(destinationsOf('STAFF').map(({ path }) => path)).toEqual([
      '/dashboard',
      '/orders',
      '/reservations',
      '/returns',
      '/shipping/print',
      '/products',
      '/stock',
      '/parts',
      '/parts/models',
      '/parts/stock',
      '/contacts',
    ]);
  });

  it('sends each member of staff to where the owner lets them work', () => {
    const staff = (...scopes: string[]) => ({ role: 'STAFF', isOwner: false, scopes }) as const;
    const aiPages = ['/ai', '/ai/inbox', '/ai/tasks', '/ai/activity', '/ai/market', '/ai/impact', '/ai/knowledge'];
    const pathsOf = (...scopes: string[]) => destinationsOf(staff(...scopes)).map(({ path }) => path);
    expect(pathsOf('ai')).toEqual([...aiPages, '/ai/mcp']);
    expect(pathsOf('shop')).toEqual(pathsOf());
    expect(pathsOf('shop', 'ai')).toEqual([...pathsOf('shop'), ...pathsOf('ai')]);
    expect([homeOf(staff()), homeOf(staff('ai')), homeOf(staff('shop', 'ai'))]).toEqual(['/orders', '/ai', '/orders']);
    expect(mayOpenPath(staff('ai'), '/ai/threads/t1')).toBe(true);
    expect(mayOpenPath(staff('ai'), '/ai/settings')).toBe(false);
    expect(mayOpenPath(staff('ai'), '/orders/12')).toBe(false);
  });

  it('opens only loose parts for whoever works with them alone', () => {
    const staff = (...scopes: string[]) => ({ role: 'STAFF', isOwner: false, scopes }) as const;
    for (const scope of ['warehouse', 'collaborator']) {
      expect(destinationsOf(staff(scope)).map(({ path }) => path)).toEqual(['/parts', '/parts/models', '/parts/stock']);
      expect(homeOf(staff(scope))).toBe('/parts');
      expect(mayOpenPath(staff(scope), '/orders')).toBe(false);
    }
    expect(mayOpenPath(staff('collaborator'), '/parts/new')).toBe(true);
    expect(mayOpenPath(staff('warehouse'), '/parts/categories')).toBe(false);
    expect(mayOpenPath(staff('ai'), '/parts')).toBe(false);
  });

  it('leaves out the groups and lists without a page for staff', () => {
    const menu = menuOf('STAFF', '/orders');
    expect(menu.map(({ key }) => key)).toEqual(['overview', 'operations']);
    expect(menu.flatMap(({ items }) => items.map(({ label }) => label))).not.toContain('Giá và ưu đãi');
  });

  it('shows a list of one page as that page', () => {
    const rows = menuOf('STAFF', '/contacts').flatMap(({ items }) => items);
    expect(rows.find(({ href }) => href === '/contacts')).toMatchObject({ label: 'Tin nhắn liên hệ', isActive: true });
  });

  it('opens the appearance page for everybody, outside the menu, and keeps a menu beside it', () => {
    const aiStaff = { role: 'STAFF', isOwner: false, scopes: ['ai'] } as const;
    for (const person of ['ADMIN', 'STAFF', aiStaff] as const) {
      expect(mayOpenPath(person, '/appearance')).toBe(true);
      expect(destinationsOf(person).map(({ path }) => path)).not.toContain('/appearance');
      expect(menuOf(person, '/appearance').length).toBeGreaterThan(0);
    }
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
    expect(findDestination('/ai/threads/t1')?.path).toBe('/ai/inbox');
    expect(findDestination('/ordersx')).toBeUndefined();
    const active = menuOf('ADMIN', '/products/report')
      .flatMap(({ items }) => items.flatMap(({ children = [] }) => children))
      .filter(({ isActive }) => isActive);
    expect(active.map(({ href }) => href)).toEqual(['/products/report']);
  });
});
