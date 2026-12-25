import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Delivery } from '../src/features/shipping/utils/delivery';
import { readPrintQuery } from '../src/features/shipping/utils/print-query';
import { refusal, signedIn, stubAdminApi } from './fake-admin-api';
import { orderOf } from './order-fixtures';
import { openAdmin } from './render-admin';
import { deliveryOf, SETUP, storedPlan, waybillOf } from './shipping-fixtures';

type Answers = Parameters<typeof stubAdminApi>[0];

const openPage = (path: string, answers: Answers, role: 'ADMIN' | 'STAFF' = 'ADMIN') => {
  const calls = stubAdminApi({ 'GET me': () => ({ body: { ...signedIn(role), scopes: [] } }), ...answers });
  const sentTo = (call: string) => calls.filter((made) => made.call === call);
  return { sentTo, user: userEvent.setup(), ...openAdmin(path) };
};
const openOrder = (delivery: Delivery, answers: Answers = {}, role?: 'ADMIN' | 'STAFF') =>
  openPage(
    '/orders/21',
    {
      'GET orders/21': () => ({ body: orderOf() }),
      'GET notifications/orders/21': () => ({ body: { alerts: [], customerNotices: [] } }),
      'GET orders/21/shipments': () => ({ body: delivery }),
      ...answers,
    },
    role,
  );

const tab = { opener: null, close: vi.fn(), location: { href: '' } };
beforeEach(() => {
  tab.close.mockClear();
  tab.location.href = '';
  vi.stubGlobal(
    'open',
    vi.fn(() => tab),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the delivery of an order', () => {
  it('books the parcels one after the other and keeps those made before a refusal', async () => {
    const booked: number[] = [];
    const { sentTo, user } = openOrder(deliveryOf({ plan: storedPlan() }), {
      'GET notifications/orders/21': () => ({ body: { alerts: [], customerNotices: [] } }),
      'GET orders/21/shipments': () => ({
        body: deliveryOf({ plan: storedPlan(), shipments: booked.map((parcelIndex) => waybillOf({ parcelIndex })) }),
      }),
      'POST orders/21/shipments': () => {
        if (booked.length === 1) return refusal(409, 'NO_CARRIER');
        booked.push(1);
        return { body: deliveryOf() };
      },
    });
    expect(await screen.findByText(/cửa hàng chịu thêm 10\.000/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Tạo vận đơn cho 2 kiện' }));
    expect(await screen.findByText(/Chưa có hãng nào giao tới địa chỉ này/)).toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'Tạo vận đơn cho 1 kiện' }));
    await waitFor(() => {
      expect(sentTo('POST orders/21/shipments')).toHaveLength(3);
    });
    const bodies = sentTo('POST orders/21/shipments').map(
      ({ body }) => body as { parcelIndex: number; requestKey: string },
    );
    expect(bodies.map(({ parcelIndex }) => parcelIndex)).toEqual([1, 2, 2]);
    expect(bodies[1]?.requestKey).toBe(bodies[2]?.requestKey);
    expect(bodies[0]?.requestKey).not.toBe(bodies[1]?.requestKey);
  });

  it('books the parcel that is left behind while the order is on its way, but not one that came back', async () => {
    const { sentTo, user } = openOrder(
      deliveryOf({ plan: storedPlan(), shipments: [waybillOf({ parcelIndex: 1, status: 'RETURNED' })] }),
      {
        'GET orders/21': () => ({ body: orderOf({ status: 'SHIPPED' }) }),
        'POST orders/21/shipments': () => ({ body: deliveryOf() }),
      },
    );
    expect(await screen.findByText(/còn 1 kiện chưa có vận đơn/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Tạo vận đơn cho 1 kiện' }));
    await waitFor(() => {
      expect(sentTo('POST orders/21/shipments')[0]?.body).toMatchObject({ parcelIndex: 2 });
    });
  });

  it('packs the order another way against the version on the screen', async () => {
    const { sentTo, user } = openOrder(deliveryOf({ plan: storedPlan() }), {
      'POST orders/21/package-plan': () => refusal(409, 'PLAN_CHANGED'),
    });
    await user.click(await screen.findByRole('button', { name: 'Dùng phương án này' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Phương án đóng gói vừa được người khác đổi.');
    expect(sentTo('POST orders/21/package-plan')[0]?.body).toEqual({ expectedVersion: 3, alternative: 0 });
  });

  it('measures the parcel of an order without a plan and compares the carriers', async () => {
    const quote = (carrierId: number, carrierName: string, feeVnd: number) => ({
      ...{ carrierId, carrierName, feeVnd, shipmentFeeVnd: feeVnd, insuranceFeeVnd: 0 },
      ...{ estimatedPickup: null, estimatedDelivery: '2 ngày' },
    });
    const { sentTo, user } = openOrder(deliveryOf(), {
      'POST orders/21/shipments/quote': () => ({ body: [quote(2, 'GHN', 30_000), quote(10, 'SPX Express', 35_000)] }),
      'POST orders/21/shipments': () => refusal(503, 'WAYBILL_UNANSWERED'),
    });
    const compare = await screen.findByRole('button', { name: 'So sánh phí' });
    await user.click(compare);
    expect(sentTo('POST orders/21/shipments/quote')).toHaveLength(0);
    for (const [label, value] of [
      ['Cân nặng (g)', '1500'],
      ['Dài (cm)', '40'],
      ['Rộng (cm)', '30'],
      ['Cao (cm)', '20'],
    ] as const)
      await user.type(screen.getByLabelText(new RegExp(`^${label.replace(/[()]/g, '\\$&')}`)), value);
    await user.click(compare);
    await user.click(await screen.findByRole('combobox', { name: 'Đơn vị vận chuyển' }));
    await user.click(await screen.findByRole('option', { name: /SPX Express/ }));
    await user.click(screen.getByRole('button', { name: 'Tạo vận đơn cho kiện này' }));
    expect(await screen.findByText(/Hãng chưa trả lời đã tạo vận đơn hay chưa/)).toBeInTheDocument();
    expect(sentTo('POST orders/21/shipments')[0]?.body).toMatchObject({
      ...{ parcelIndex: 1, carrierId: 10 },
      package: { weightGram: 1500, lengthCm: 40, widthCm: 30, heightCm: 20, fragile: true },
    });
    // The waybill may exist without an answer, so the page asks what the server knows.
    expect(sentTo('GET orders/21/shipments').length).toBeGreaterThan(1);
  });

  it('prints the label of a waybill in its own tab', async () => {
    const { sentTo, user } = openOrder(deliveryOf({ shipments: [waybillOf()] }), {
      'POST shipping/print-batches': () => ({
        ...{ status: 201 },
        body: { id: 9, size: 'A6', labelCount: 1, reprintCount: 0, createdAt: '2026-12-24T03:00:00.000Z' },
      }),
    });
    await user.click(await screen.findByRole('button', { name: 'In phiếu giao hàng' }));
    await waitFor(() => {
      expect(tab.location.href).toBe('/api/v1/admin/shipping/print-batches/9/labels.pdf');
    });
    expect(sentTo('POST shipping/print-batches')[0]?.body).toEqual({ shipmentIds: [31], size: 'A6' });
  });

  it('cancels and corrects a waybill only with a reason', async () => {
    const { sentTo, user } = openOrder(deliveryOf({ shipments: [waybillOf({ mode: 'live', isUnanswered: true })] }), {
      'POST orders/21/shipments/31/cancel': () => refusal(409, 'SHIPMENT_PICKED_UP'),
      'POST orders/21/shipments/31/status': () => ({ body: deliveryOf() }),
    });
    const cancel = await screen.findByRole('button', { name: 'Hủy vận đơn này' });
    expect(screen.getByText(/Hãy tìm mã MU21-K1 trên SuperAI/)).toBeInTheDocument();
    await user.click(cancel);
    expect(sentTo('POST orders/21/shipments/31/cancel')).toHaveLength(0);
    await user.type(screen.getByLabelText(/^Lý do hủy vận đơn/), 'Đổi hãng');
    await user.click(cancel);
    expect(await screen.findByText(/Hãng đã lấy hàng nên không hủy/)).toBeInTheDocument();

    await user.click(screen.getByRole('combobox', { name: /Trạng thái mới/ }));
    await user.click(await screen.findByRole('option', { name: 'Đã lấy hàng' }));
    await user.click(screen.getByRole('button', { name: 'Lưu trạng thái' }));
    expect(sentTo('POST orders/21/shipments/31/status')).toHaveLength(0);
    await user.type(screen.getByLabelText('Lý do'), 'Hãng báo chậm');
    await user.click(screen.getByRole('button', { name: 'Lưu trạng thái' }));
    await waitFor(() => {
      expect(sentTo('POST orders/21/shipments/31/status')[0]?.body).toEqual({
        ...{ status: 'PICKED_UP', reason: 'Hãng báo chậm' },
      });
    });
  });

  it('lets staff book and print, but not cancel or correct', async () => {
    openOrder(deliveryOf({ plan: storedPlan(), shipments: [waybillOf()] }), {}, 'STAFF');
    expect(await screen.findByRole('button', { name: 'Tạo vận đơn cho 1 kiện' })).toBeEnabled();
    expect(screen.queryByText('Sửa trạng thái vận đơn')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Hủy vận đơn này' })).not.toBeInTheDocument();
  });

  it('waits for the upfront transfer', async () => {
    openOrder(deliveryOf({ plan: storedPlan() }), { 'GET orders/21': () => ({ body: orderOf({ prepaidVnd: 0 }) }) });
    expect(await screen.findByText('Vận đơn được tạo sau khi khách chuyển khoản trước.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Tạo vận đơn/ })).not.toBeInTheDocument();
  });
});

describe('the labels at the end of the day', () => {
  const label = (shipmentId: number, values: object = {}) => ({
    ...{ shipmentId, orderId: shipmentId, orderCode: `MU${shipmentId}`, mode: 'simulate', carrierName: 'GHN' },
    ...{ carrierCode: '', trackingNumber: `SIM${shipmentId}`, parcelIndex: 1, parcelCount: 1, cartonCode: 'VUA' },
    ...{ weightGram: 1500, recipientName: 'An Nguyễn', phone: '0900000001', address: '1 Đường Thử' },
    ...{ codAmountVnd: 0, note: null, items: [{ name: 'HG Aerial', quantity: 1 }], printedAt: null, printCount: 0 },
    ...{ createdAt: '2026-12-24T03:00:00.000Z', ...values },
  });
  const waiting = (orderId: number, isPlanned: boolean) => ({
    ...{
      orderId,
      orderCode: `MU${orderId}`,
      isPlanned,
      isOnItsWay: false,
      missingParcels: 2,
      recipientName: 'Bình Trần',
    },
    address: '2 Đường Thử',
  });
  const LISTS: Answers = {
    'GET shipping/print-queue': () => ({
      body: {
        labels: [label(1), label(2, { printedAt: '2026-12-24T04:00:00.000Z', printCount: 1 }), label(3)],
        ordersWithoutWaybill: [waiting(21, true), waiting(22, false)],
        counts: { unprinted: 5, printed: 1 },
      },
    }),
    'GET shipping/print-batches': () => ({ body: [] }),
  };

  it('starts with today and reads the rest from the address', () => {
    const now = new Date('2026-12-23T18:00:00.000Z');
    const read = (address: string) => readPrintQuery(new URLSearchParams(address), now);
    expect(read('')).toEqual({ state: 'unprinted', day: '2026-12-24' });
    expect(read('state=lost&day=yesterday')).toEqual({ state: 'unprinted', day: '2026-12-24' });
    expect(read('state=printed&day=2026-12-20')).toEqual({ state: 'printed', day: '2026-12-20' });
    expect(read('day=all')).toEqual({ state: 'unprinted', day: null });
  });

  it('prints what was never printed, on the chosen paper', async () => {
    const { sentTo, user } = openPage(
      '/shipping/print',
      { ...LISTS, 'POST shipping/print-batches': () => refusal(409, 'LABEL_NOT_PRINTABLE') },
      'STAFF',
    );
    expect(await screen.findByText(/Còn 2 nhãn chưa in của những ngày khác/)).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'Chọn MU3 kiện 1' }));
    await user.click(screen.getByRole('combobox', { name: 'Khổ nhãn' }));
    await user.click(await screen.findByRole('option', { name: /A4/ }));
    await user.click(screen.getByRole('button', { name: 'In 1 nhãn' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Có kiện không còn ở cửa hàng.');
    expect(sentTo('POST shipping/print-batches')[0]?.body).toEqual({ shipmentIds: [1], size: 'A4' });
    expect(tab.close).toHaveBeenCalled();
  });

  it('books every parcel of an order that was forgotten', async () => {
    const { sentTo, user } = openPage('/shipping/print', {
      ...LISTS,
      'GET notifications/orders/21': () => ({ body: { alerts: [], customerNotices: [] } }),
      'GET orders/21/shipments': () => ({ body: deliveryOf({ plan: storedPlan() }) }),
      'POST orders/21/shipments': () => ({ body: deliveryOf() }),
    });
    expect(await screen.findByRole('link', { name: 'Đo kiện ở trang đơn' })).toHaveAttribute('href', '/orders/22');
    await user.click(screen.getByRole('button', { name: 'Tạo vận đơn cho MU21' }));
    expect(await screen.findByText('Đã tạo vận đơn cho MU21.')).toBeInTheDocument();
    expect(sentTo('POST orders/21/shipments').map(({ body }) => (body as { parcelIndex: number }).parcelIndex)).toEqual(
      [1, 2],
    );
  });
});

describe('the settings of the delivery', () => {
  const openSetup = (answers: Answers = {}, setup = SETUP) =>
    openPage('/shipping', { 'GET shipping/setup': () => ({ body: setup }), ...answers });

  it('saves a warehouse of SuperAI without describing it again', async () => {
    const { sentTo, user } = openSetup({ 'PUT shipping/origin': () => refusal(400, 'WAREHOUSE_INVALID') });
    await user.click(await screen.findByRole('checkbox', { name: /Tự tạo vận đơn/ }));
    await user.click(screen.getByRole('button', { name: 'Lưu cài đặt giao hàng' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Kho này không còn hoạt động trên SuperAI.');
    expect(sentTo('PUT shipping/origin')[0]?.body).toEqual({
      ...{ warehouseCode: 'KHO01', viewConfig: '1', autoCreate: false },
      defaultPackage: { weightGram: 1200, lengthCm: 30, widthCm: 20, heightCm: 15 },
    });
  });

  it('asks for the area of the warehouse while SuperAI is not connected', async () => {
    const { sentTo, user } = openSetup(
      { 'PUT shipping/origin': () => ({ body: SETUP.origin }) },
      { ...SETUP, origin: null, carrier: { ...SETUP.carrier, isEnabled: false, warehouses: [] } },
    );
    const save = await screen.findByRole('button', { name: 'Lưu cài đặt giao hàng' });
    await user.type(screen.getByLabelText(/^Mã kho/), 'KHO-1');
    await user.click(save);
    expect(sentTo('PUT shipping/origin')).toHaveLength(0);
    await user.type(screen.getByLabelText(/^Quận, huyện/), 'Quận Mẫu');
    await user.type(screen.getAllByLabelText(/^Tỉnh, thành phố/)[0]!, 'Hà Nội');
    await user.click(save);
    await waitFor(() => {
      expect(sentTo('PUT shipping/origin')[0]?.body).toMatchObject({
        ...{ warehouseCode: 'KHO-1', districtName: 'Quận Mẫu', provinceName: 'Hà Nội' },
      });
    });
    expect(screen.queryByText('Cập nhật trạng thái từ SuperAI')).not.toBeInTheDocument();
  });

  it('checks the place of the shop before it is saved', async () => {
    const { sentTo, user } = openSetup({ 'PUT shipping/showroom': () => ({ body: {} }) });
    const save = await screen.findByRole('button', { name: 'Lưu địa chỉ cửa hàng' });
    await user.type(screen.getByLabelText(/^Tên hiển thị/), 'Cửa hàng mẫu');
    await user.type(screen.getByLabelText(/^Địa chỉ đầy đủ/), '9 Đường Mẫu');
    await user.type(screen.getByLabelText(/^Tỉnh, thành phố/), 'Hà Nội');
    await user.type(screen.getByLabelText('Vĩ độ'), '10,5');
    await user.click(save);
    expect(screen.getByText('Từ 102 đến 110.')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Kinh độ'), '106.7');
    await user.click(save);
    await waitFor(() => {
      expect(sentTo('PUT shipping/showroom')[0]?.body).toMatchObject({
        ...{ name: 'Cửa hàng mẫu', latitude: 10.5, longitude: 106.7, leadHours: 24 },
      });
    });
  });

  it('keeps limits of a carrier of their own', async () => {
    const { sentTo, user } = openSetup({ 'PUT shipping/packing': () => ({ body: SETUP.packing }) });
    await user.click(await screen.findByRole('combobox', { name: 'Thêm giới hạn riêng cho hãng' }));
    await user.click(await screen.findByRole('option', { name: 'GHN' }));
    const ofCarrier = within(screen.getByRole('group', { name: 'GHN' }));
    const side = ofCarrier.getByLabelText(/^Cạnh dài nhất/);
    await user.clear(side);
    await user.click(screen.getByRole('button', { name: 'Lưu cách đóng gói' }));
    expect(ofCarrier.getByText('Từ 10 đến 300.')).toBeInTheDocument();
    await user.type(side, '80');
    await user.click(ofCarrier.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'Lưu cách đóng gói' }));
    await waitFor(() => {
      expect(sentTo('PUT shipping/packing')).toHaveLength(1);
    });
    const sent = sentTo('PUT shipping/packing')[0]?.body as { carriers: unknown[]; settings: object };
    expect(sent.carriers).toHaveLength(2);
    expect(sent.carriers[1]).toEqual({
      ...{ key: '2', maxWeightGram: 20_000, maxSideCm: 80, maxSumCm: 150, volumetricDivisor: 5000, verified: true },
    });
    expect(sent.settings).not.toHaveProperty('maxUnits');
  });

  it('refuses a carton that is smaller outside than inside, and a code twice', async () => {
    const { sentTo, user } = openSetup({ 'PUT shipping/cartons': () => ({ body: SETUP.cartons }) });
    await user.click(await screen.findByRole('button', { name: 'Sửa thùng VUA' }));
    const dialog = within(screen.getByRole('dialog'));
    const outside = dialog.getByLabelText(/^Ngoài: dài/);
    await user.clear(outside);
    await user.type(outside, '39');
    await user.click(dialog.getByRole('button', { name: 'Lưu thùng' }));
    expect(dialog.getByRole('alert')).toHaveTextContent('Kích thước ngoài không được nhỏ hơn');
    await user.clear(outside);
    await user.type(outside, '42');
    await user.click(dialog.getByRole('button', { name: 'Lưu thùng' }));
    await waitFor(() => {
      expect(sentTo('PUT shipping/cartons')[0]?.body).toEqual({ ...SETUP.cartons[0], outerLengthCm: 42 });
    });
    await user.click(await screen.findByRole('button', { name: 'Thêm thùng' }));
    await user.type(screen.getByLabelText(/^Mã thùng/), 'vua');
    await user.click(screen.getByRole('button', { name: 'Lưu thùng' }));
    expect(screen.getByText('Đã có thùng mang mã này.')).toBeInTheDocument();
  });
});
