import type { Policy } from '../src/features/policies/utils/policy';
import type { CostRecord, PricePage, ProductPrices } from '../src/features/pricing/utils/price';
import type { SaleCampaign, SaleCandidate } from '../src/features/sales/utils/sale';

const AT = '2026-12-20T03:00:00.000Z';

export const costRecord = (values: Partial<CostRecord> = {}): CostRecord => ({
  ...{ id: 31, productId: 3, version: 1, status: 'DRAFT', buyInVnd: 280_000, repairVnd: 0, packagingVnd: 12_000 },
  ...{ handlingVnd: 0, shippingSubsidyVnd: 0, fixedFeeVnd: 0, expectedReturnVnd: 0, reason: 'Phiếu nhập 7' },
  ...{ proposedByUserId: 9, approvedByUserId: null, approvedAt: null, createdAt: AT },
  ...values,
});

export const productPrices = (values: Partial<ProductPrices> = {}): ProductPrices => ({
  ...{ id: 3, sku: 'HG-AERIAL', name: 'HG Aerial', imageUrl: '/uploads/a.webp', listPriceVnd: 466_667 },
  ...{ sellingPriceVnd: 420_000, sellingPriceApprovedAt: AT, buybackPriceVnd: 294_000, importPriceVnd: 280_000 },
  ...{ unitCostVnd: 280_000, isListPriceVerified: true, isMismatched: false, costs: [] },
  ...values,
});

export const pricePage = (...items: ProductPrices[]): PricePage => ({
  ...{ items, page: 1, perPage: 30, total: items.length },
  summary: { products: 8, pending: 2, mismatched: 1, sellingPriceUnapproved: 3, soldAtSellingPrice: 0 },
});

export const candidateOf = (values: Partial<SaleCandidate> = {}): SaleCandidate => ({
  ...{ productId: 3, sku: 'HG-AERIAL', name: 'HG Aerial', imageUrl: '/uploads/a.webp', scale: '1/144' },
  ...{ listPriceVnd: 500_000, unitCostVnd: 280_000, stock: 4, ageDays: 10, discountPercent: 0, maximumPercent: 15 },
  ...values,
});

export const campaignOf = (values: Partial<SaleCampaign> = {}): SaleCampaign => ({
  ...{ id: 5, key: 'made-up', kind: 'manual', title: 'Tuần lễ Gunpla', description: 'Kit mới', revokedAt: null },
  ...{ startsAt: '2026-12-20T03:00:00.000Z', endsAt: '2126-12-27T03:00:00.000Z', createdByUserId: 7, createdAt: AT },
  products: [{ id: 3, sku: 'HG-AERIAL', percent: 12, price: 500_000, costVnd: 280_000 }],
  ...values,
});

export const policyOf = (values: Partial<Policy> = {}): Policy => ({
  ...{ id: 1, name: 'voucher', version: 2, reason: 'Chặt hơn', approvedByUserId: 7, createdAt: AT },
  settings: {
    ...{ keepPlainBps: 8250, keepStackBps: 7500, minimumProfitVnd: 60_000, minimumMarginBps: 500, feeBps: 0 },
    ...{ pointReserveVnd: 1120, pricingApproval: 'recorded' },
  },
  ...values,
});
