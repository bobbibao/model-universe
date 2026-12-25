import type { Delivery, PackagePlan, StoredPlan, Waybill } from '../src/features/shipping/utils/delivery';
import type { DeliverySetup } from '../src/features/shipping/utils/setup';

const AT = '2026-12-24T03:00:00.000Z';

const parcelOf = (index: number, name: string): PackagePlan['parcels'][number] => ({
  ...{ index, cartonCode: 'VUA', cartonName: 'Thùng vừa', outerCm: [41, 31, 26], actualWeightGram: 1500 },
  ...{ volumetricWeightGram: 6600, billableWeightGram: 6600, feeVnd: 30_000, goodsValueVnd: 500_000 },
  items: [{ orderItemId: index, productId: index, name, quantity: 1 }],
  placements: [{ key: '1', x: 0, y: 0, z: 0, lengthCm: 30, widthCm: 20, heightCm: 10 }],
});

const planOf = (names: readonly string[]): PackagePlan => ({
  ...{ algorithmVersion: '1', carrierId: 2, carrierRuleVerified: true },
  parcels: names.map((name, index) => parcelOf(index + 1, name)),
  ...{ carrierFeeVnd: 30_000 * names.length, cartonVnd: 8_000, handlingVnd: 3_000, totalVnd: 71_000 },
});

export const storedPlan = (values: Partial<StoredPlan> = {}): StoredPlan => ({
  ...{ id: 6, version: 3, plan: planOf(['HG Aerial', 'RG Hi-Nu']), alternatives: [planOf(['HG Aerial'])] },
  ...{ estimatedProductIds: [], chargedFeeVnd: 50_000, createdByUserId: null, note: null, createdAt: AT },
  ...values,
});

export const waybillOf = (values: Partial<Waybill> = {}): Waybill => ({
  ...{ id: 31, parcelIndex: 1, parcelCount: 2, status: 'AWAITING_PICKUP', carrierName: 'GHN', carrierId: 2 },
  ...{ trackingCode: 'SIM-MADE-UP', trackingNumber: 'SIM1', trackingUrl: null, codAmountVnd: 400_000 },
  ...{ shopCode: 'MU21-K1', mode: 'simulate', shippingFeeVnd: 30_000, packagePlanId: 6, failureReason: null },
  ...{ isUnanswered: false, createdByUserId: null, lastSyncedAt: null, printedAt: null, createdAt: AT },
  package: {
    ...{ weightGram: 1500, lengthCm: 41, widthCm: 31, heightCm: 26, fragile: true, note: null },
    declaredValueVnd: 500_000,
  },
  recipient: {
    ...{ name: 'An Nguyễn', phone: '0900000001', address: '1 Đường Thử', ward: 'Phường Bến Nghé', district: null },
    ...{ city: 'Thành phố Hồ Chí Minh', provinceCode: null, districtCode: null, communeCode: null, note: null },
  },
  history: [],
  ...values,
});

export const deliveryOf = (values: Partial<Delivery> = {}): Delivery => ({ shipments: [], plan: null, ...values });

const WAREHOUSE = {
  ...{ phone: '0900000009', address: '9 Đường Mẫu', communeName: 'Phường Sài Gòn', districtName: 'Quận Mẫu' },
  provinceName: 'Thành phố Hồ Chí Minh',
};
const BOX = { weightGram: 1200, lengthCm: 30, widthCm: 20, heightCm: 15 };
const RULE = { maxWeightGram: 20_000, maxSideCm: 100, maxSumCm: 150, volumetricDivisor: 5000, verified: false };

export const SETUP: DeliverySetup = {
  origin: {
    ...WAREHOUSE,
    ...{ warehouseCode: 'KHO01', warehouseName: 'Kho mẫu', viewConfig: '1', defaultPackage: BOX, autoCreate: true },
  },
  showroom: null,
  packing: {
    settings: {
      ...{ paddingCm: 2, wrapCm: 1, maxStackLoadGram: 3000, handlingVndPerParcel: 3000, splitPenaltyVnd: 5000 },
      ...{ maxParcelsPerOrder: 4, minSupportRatio: 0.7, maxUnits: 30 },
    },
    carriers: [{ key: 'default', ...RULE }],
    fallback: { ...BOX, orientation: 'flat' },
  },
  cartons: [
    {
      ...{ code: 'VUA', name: 'Thùng vừa', innerLengthCm: 40, innerWidthCm: 30, innerHeightCm: 25 },
      ...{ outerLengthCm: 41, outerWidthCm: 31, outerHeightCm: 26, tareWeightGram: 300, costVnd: 8000 },
      ...{ maxLoadGram: 15_000, isActive: true },
    },
  ],
  carrier: {
    ...{ isEnabled: true, mode: 'simulate', isWebhookRegistered: false },
    warehouses: [
      { ...WAREHOUSE, code: 'KHO01', name: 'Kho mẫu', isActive: true },
      { ...WAREHOUSE, code: 'KHO02', name: 'Kho cũ', isActive: false },
    ],
  },
};
