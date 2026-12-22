import { ACCOUNTS } from '../shop/environment.ts';
import { SKU } from './fixtures.ts';
import { type IScenario } from './scenario.interface.ts';

/** What an owner sets up before trading: staff, stock, ownership checks and the approved rules of each service. */
export const opening: IScenario = {
  name: '01-opening',
  visitors: ['admin'],
  run: async (shop) => {
    const accountId = async (email: string) => {
      const found = await shop.quietly('admin', 'GET', `/api/admin/users?q=${email}&per_page=1`);
      return found.number('payload.data.0.id');
    };
    const finance = await accountId(ACCOUNTS.finance.email);
    await shop.put('admin', `/api/admin/users/${await accountId(ACCOUNTS.staff.email)}/role`, { role: 'STAFF' });
    await shop.put('admin', `/api/admin/users/${finance}/role`, { role: 'ADMIN' });
    await shop.post('admin', `/api/admin/commerce/access/${finance}`, {
      scopes: ['finance', 'compliance'],
      reason: 'Người duyệt thứ hai',
    });

    for (const [index, sku] of Object.values(SKU).entries()) {
      const id = await shop.productId(sku);
      const product = await shop.quietly('admin', 'GET', `/api/admin/products/${id}`);
      await shop.post('admin', `/api/admin/products/${id}/stock-adjustment`, {
        newStock: 20,
        expectedStock: product.number('stock'),
        reason: 'count',
        note: 'Kiểm kho trước khi chạy kiểm thử',
        requestKey: `00000000-0000-4000-8000-00000000000${index}`,
      });
    }
    await shop.post('admin', `/api/admin/products/${await shop.productId(SKU.hold)}/verify-ownership`, {
      ownershipVerified: true,
      reference: 'ACCEPTANCE-OWNERSHIP',
    });

    const approve = (name: string, settings: object) =>
      shop.post('admin', `/api/admin/commerce/policies/${name}/approve`, {
        settings,
        version: 0,
        confirmApproval: true,
        reason: 'Chỉ dùng cho kiểm thử',
      });
    await approve('reservation', {
      priceBasis: 'net_merchandise',
      dayCutoff: 'elapsed_24h',
      extensionMode: 'original_start_tiers',
      ruleVersion: 'hold-deposit-2026-10-28',
    });
    await approve('buyback', { inboundCod: 'not_supported' });
    await approve('pawn', {
      calculation: 'compound_0_3_v2',
      cashFlowClock: 'elapsed_24h_periods',
      legalMode: 'approved',
      legalReference: 'ACCEPTANCE-TEST-ONLY',
      dailyRateBasisPoints: 30,
      dayCount: 'completed_days',
      rounding: 'nearest',
      graceDays: 2,
      interestStopEvent: 'verified_repayment',
    });
  },
};
