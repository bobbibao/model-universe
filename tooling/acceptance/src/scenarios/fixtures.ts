import { type ShopUnderTest, type Visitor } from '../recording/shop-under-test.ts';

/** Products of the seeded catalogue, one per scenario, so no scenario depends on another's stock. */
export const SKU = {
  deposit: 'MU-MN-MNP-XH04-BAN-THUONG',
  full: 'MU-MN-MNP-XH05-BAN-THUONG-KEM-NGUA-BACH-LONG',
  vouchers: 'MU-CD-CD-01B-BLACK-VERSION',
  returns: 'MU-HEMOXIAN-NBD-009-SET-VERSION',
  replacement: 'MU-MN-MNP-XH03-BAN-THUONG',
  hold: 'MU-INERA-RT-002-BAN-THUONG',
  service: 'MU-MN-MNP-XH15-BAN-THUONG',
  points: 'MU-INERA-FNR009-BAN-THUONG',
} as const;

export const ADDRESS = {
  provinceCode: '79',
  provinceName: 'Thành phố Hồ Chí Minh',
  districtCode: '760',
  districtName: 'Quận 1',
  communeCode: '26734',
  communeName: 'Phường Bến Thành',
  street: '12 Lê Lợi',
  latitude: 10.7731,
  longitude: 106.7004,
};
export const RECIPIENT = {
  recipientName: 'Khách Kiểm Thử',
  phone: '0901234567',
  address: '12 Lê Lợi',
  city: 'Thành phố Hồ Chí Minh',
};

const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];
/** The shop checks the first bytes of a file and refuses the same view twice, so each photo has bytes of its own. */
export const photo = (view: number): File =>
  new File([new Uint8Array([...PNG_SIGNATURE, view])], `goc-chup-${view}.png`, { type: 'image/png' });
export const video = (): File =>
  new File([new Uint8Array([0, 0, 0, 8]), 'ftypisom'], 'mo-hop.mp4', { type: 'video/mp4' });

interface IPurchase {
  readonly sku: string;
  readonly key: string;
  readonly plan: 'deposit' | 'full';
  readonly quantity?: number;
  /** Who buys; the customer unless told otherwise. */
  readonly as?: Visitor;
  readonly extra?: Readonly<Record<string, unknown>>;
}

export const checkoutBody = async (
  shop: ShopUnderTest,
  { sku, key, plan, quantity = 1, as = 'customer', extra }: IPurchase,
) => {
  const items = [{ productId: await shop.productId(sku), quantity }];
  return {
    items,
    shipping: RECIPIENT,
    fulfillmentMethod: 'COURIER_COD',
    deliveryAddress: ADDRESS,
    paymentPlan: plan,
    requestKey: key,
    locale: 'vi',
    ...(await shop.shownPrice(as, { items, address: ADDRESS, couponCode: extra?.couponCode })),
    ...extra,
  };
};

/** Confirms a paid order, waits for its waybill and lets the carrier deliver it. */
export const deliver = async (shop: ShopUnderTest, orderId: number, confirmer: Visitor = 'staff'): Promise<void> => {
  await shop.post(confirmer, '/api/admin/orders/confirm', { orderIds: [orderId] });
  const shipment = await shop.shipmentOf(orderId);
  for (const status of ['PICKED_UP', 'IN_TRANSIT', 'DELIVERED'])
    await shop.post('admin', `/api/admin/orders/shipments/${shipment}/events`, { status }, { orderId });
};
