import { staffMayCall, staffMayOpen } from '../../src/shared/staff-access';

// The staff role (owner request 2026-12-02): orders and product drafts; money, prices, approvals and settings stay the
// admin's.
describe('staff access', () => {
  it('lets staff handle orders but never cancel, refund or take money', () => {
    expect(staffMayCall('GET', '/admin/orders')).toBe(true);
    expect(staffMayCall('GET', '/admin/orders/12')).toBe(true);
    expect(staffMayCall('POST', '/admin/orders/confirm')).toBe(true);
    expect(staffMayCall('POST', '/admin/orders/12/shipments')).toBe(true);
    expect(staffMayCall('POST', '/admin/orders/direct-sale')).toBe(true);
    expect(staffMayCall('POST', '/admin/orders/12/prepayment')).toBe(false);
    expect(staffMayCall('POST', '/admin/orders/12/collection')).toBe(false);
    expect(staffMayCall('POST', '/admin/orders/12/payment-status')).toBe(false);
    expect(staffMayCall('POST', '/admin/orders/12/cancel-request/reject')).toBe(false);
    expect(staffMayCall('POST', '/admin/orders/shipments/4/cancel')).toBe(false);
  });

  it('lets staff add and edit product drafts but not delete, approve prices or touch settings', () => {
    expect(staffMayCall('POST', '/admin/products')).toBe(true);
    expect(staffMayCall('PUT', '/admin/products/3')).toBe(true);
    expect(staffMayCall('POST', '/admin/uploads/images')).toBe(true);
    expect(staffMayCall('DELETE', '/admin/products/3')).toBe(false);
    expect(staffMayCall('POST', '/admin/products/bulk')).toBe(false);
    expect(staffMayCall('GET', '/admin/finance/report')).toBe(false);
    expect(staffMayCall('GET', '/admin/marketing/options')).toBe(false);
    expect(staffMayCall('PUT', '/admin/users/2/role')).toBe(false);
    expect(staffMayCall('GET', '/admin/commerce/money-operations')).toBe(false);
    expect(staffMayCall('PUT', '/admin/shipping/origin')).toBe(false);
  });

  it('opens only the staff pages', () => {
    expect(staffMayOpen('/admin/orders')).toBe(true);
    expect(staffMayOpen('/admin/orders/5')).toBe(true);
    expect(staffMayOpen('/admin/products/new')).toBe(true);
    expect(staffMayOpen('/admin/products/report')).toBe(false);
    expect(staffMayOpen('/admin/finance')).toBe(false);
    expect(staffMayOpen('/admin/customers')).toBe(false);
    expect(staffMayOpen('/admin/shipping')).toBe(false);
    expect(staffMayOpen('/admin/shipping/print')).toBe(true);
  });
});
