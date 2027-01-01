import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { IWaybillRequest } from '#modules/sales/shipping/application/shipments/carrier-gateway.interface.js';
import { SuperAiGateway } from '#modules/sales/shipping/infrastructure/superai/superai.gateway.js';
import { accepted, refused, SuperAiServer } from '#test/fakes/superai.server.js';

const OPTIONS = { token: 'token-1', previousToken: undefined, mode: 'simulate' } as const;
const server = new SuperAiServer();
let gateway: SuperAiGateway;

beforeAll(() => server.start());
afterAll(() => server.stop());
beforeEach(() => {
  server.calls.length = 0;
  server.answers.clear();
  gateway = new SuperAiGateway({ ...OPTIONS, baseUrl: server.baseUrl });
});

const route = {
  from: { provinceName: 'Thành phố Hồ Chí Minh', districtName: 'Quận Gò Vấp' },
  to: { provinceName: 'Thành phố Hà Nội', districtName: 'Quận Hoàn Kiếm', isTwoLevel: false },
};
const parcel = { weightGram: 3600, valueVnd: 499_000 };

describe('quotes', () => {
  it('sends the billed weight and the value with the token, and rounds the fees to whole VND', async () => {
    server.answers.set('POST /orders/price', () =>
      accepted({
        services: [
          { carrier_id: 2, carrier_name: 'GHN', shipment_fee: 19_000, insurance_fee: 0 },
          {
            carrier_id: '10',
            carrier_name: 'SPX Express',
            shipment_fee: '14000',
            insurance_fee: 2500.4,
            estimated_delivery: 'Khoảng 2.4 - 2.9 ngày',
          },
        ],
      }),
    );
    const quotes = await gateway.quote(route, parcel);
    expect(server.calls).toEqual([
      {
        method: 'POST',
        path: '/orders/price',
        token: 'token-1',
        body: {
          sender_province: 'Thành phố Hồ Chí Minh',
          sender_district: 'Quận Gò Vấp',
          receiver_new_address: '0',
          receiver_province: 'Thành phố Hà Nội',
          receiver_district: 'Quận Hoàn Kiếm',
          weight: 3600,
          value: 499_000,
        },
      },
    ]);
    expect(quotes[0]).toMatchObject({ carrierId: 2, feeVnd: 19_000, estimatedDelivery: null });
    expect(quotes[1]).toMatchObject({
      carrierId: 10,
      shipmentFeeVnd: 14_000,
      insuranceFeeVnd: 2500,
      feeVnd: 16_500,
      estimatedDelivery: 'Khoảng 2.4 - 2.9 ngày',
    });
  });

  it('marks an address with two levels', async () => {
    server.answers.set('POST /orders/price', () => accepted(null));
    const to = { provinceName: 'Thành phố Hà Nội', districtName: 'Phường Hoàn Kiếm', isTwoLevel: true };
    expect(await gateway.quote({ ...route, to }, parcel)).toEqual([]);
    expect(server.calls[0]?.body).toMatchObject({ receiver_new_address: '1', receiver_district: 'Phường Hoàn Kiếm' });
  });

  it('turns a refusal in an HTTP 200 answer into a conflict and does not repeat it', async () => {
    server.answers.set('POST /orders/price', () => refused('Địa chỉ không hợp lệ'));
    await expect(gateway.quote(route, parcel)).rejects.toMatchObject({
      code: 'conflict',
      reason: 'CARRIER_REFUSED',
      message: 'SuperAI refused the request: Địa chỉ không hợp lệ',
    });
    expect(server.calls).toHaveLength(1);
  });

  it('asks once more when SuperAI is down', async () => {
    let isDown = true;
    server.answers.set('POST /orders/price', () => {
      const answer = isDown ? { status: 503, body: {} } : accepted({ services: [] });
      isDown = false;
      return answer;
    });
    expect(await gateway.quote(route, parcel)).toEqual([]);
    expect(server.calls).toHaveLength(2);
  });
});

describe('areas', () => {
  it('reads both levels without the token, sorts them and keeps them for the day', async () => {
    server.answers.set('GET /areas/province', () =>
      accepted([
        { code: 79, name: 'Thành phố Hồ Chí Minh' },
        { code: 1, name: 'Đà Nẵng' },
      ]),
    );
    server.answers.set('GET /areas/communes', () => accepted([{ commune_code: 'P29C0120', commune_name: 'Kim Mã' }]));
    const provinces = await gateway.listProvinces(3);
    expect(provinces.map(({ name }) => name)).toEqual(['Đà Nẵng', 'Thành phố Hồ Chí Minh']);
    expect(await gateway.listProvinces(3)).toBe(provinces);
    expect(await gateway.listCommunes({ provinceCode: 'P29' })).toEqual([{ code: 'P29C0120', name: 'Kim Mã' }]);
    expect(server.calls.map(({ path, token }) => [path, token])).toEqual([
      ['/areas/province', undefined],
      ['/areas/communes?province_code=P29', undefined],
    ]);
  });

  it('that do not exist stop nobody from asking for a fee', async () => {
    server.answers.set('GET /areas/district', () => ({ status: 404, body: {} }));
    for (let times = 0; times < 6; times += 1)
      await expect(gateway.listDistricts('999')).rejects.toMatchObject({ code: 'conflict' });
    server.answers.set('POST /orders/price', () => accepted({ services: [] }));
    expect(await gateway.quote(route, parcel)).toEqual([]);
  });
});

it('says that the carriers do not answer, also while nobody asks them for a while', async () => {
  server.answers.set('GET /warehouses', () => ({ status: 503, body: {} }));
  for (let times = 0; times < 5; times += 1)
    await expect(gateway.listWarehouses()).rejects.toMatchObject({ code: 'unavailable' });
  expect(server.calls).toHaveLength(5);
});

it('needs a token for everything else', async () => {
  const without = new SuperAiGateway({ ...OPTIONS, token: undefined, baseUrl: server.baseUrl });
  expect(without.isEnabled).toBe(false);
  await expect((async () => without.listWarehouses())()).rejects.toMatchObject({ code: 'unavailable' });
});

const waybill: IWaybillRequest = {
  requestKey: 'request-1',
  warehouseCode: 'WH-1',
  viewConfig: '1',
  carrierId: 10,
  carrierName: 'SPX Express',
  recipient: {
    name: 'Nguyễn Văn A',
    phone: '0900000000',
    address: '12 Kim Mã',
    ward: 'Phường Kim Mã',
    district: null,
    city: 'Thành phố Hà Nội',
    provinceCode: '1',
    districtCode: null,
    communeCode: 'P29C0120',
    note: null,
  },
  isTwoLevel: true,
  codAmountVnd: 800_000,
  declaredValueVnd: 1_000_000,
  weightGram: 3600,
  expectedFeeVnd: 30_000,
  shopCode: 'MU901',
  note: 'x'.repeat(600),
  products: [{ sku: '5', name: 'RX-78-2', priceVnd: 1_000_000, quantity: 1 }],
};

describe('waybills', () => {
  it('are made up in the mode `simulate`, the same for the same request, and nobody is called', async () => {
    const booking = await gateway.book(waybill);
    expect(booking).toMatchObject({
      carrierId: 10,
      shippingFeeVnd: 30_000,
      trackingNumber: expect.stringMatching(/^SIM[0-9A-F]{9}$/) as string,
    });
    expect(await gateway.book(waybill)).toEqual(booking);
    expect(server.calls).toEqual([]);
  });

  it('name the ward of a two-level address as the district and let the shop pay the carrier', async () => {
    const live = new SuperAiGateway({ ...OPTIONS, baseUrl: server.baseUrl, mode: 'live' });
    const answer = { superai_code: 'S1', carrier_id: '10', carrier_name: 'SPX', carrier_code: 'SPXVN1', fee: '29000' };
    server.answers.set('POST /orders/create', () => accepted({ ...answer, insurance: 1000, status: 1 }));
    expect(await live.book(waybill)).toEqual({
      trackingNumber: 'S1',
      carrierId: 10,
      carrierName: 'SPX',
      carrierCode: 'SPXVN1',
      trackingUrl: 'https://spx.vn/track?SPXVN1',
      carrierStatus: '1',
      shippingFeeVnd: 30_000,
    });
    const body = server.calls[0]!.body!;
    expect(body).toMatchObject({ district: 'Phường Kim Mã', receiver_new_address: '1', payer: '1', amount: 800_000 });
    expect(body).not.toHaveProperty('commune');
    expect(body.note).toHaveLength(500);
  });

  it('are asked for once: a refusal is a conflict and silence is not', async () => {
    const live = new SuperAiGateway({ ...OPTIONS, baseUrl: server.baseUrl, mode: 'live' });
    server.answers.set('POST /orders/create', () => refused('Địa chỉ không hợp lệ'));
    await expect(live.book(waybill)).rejects.toMatchObject({ code: 'conflict' });
    server.answers.set('POST /orders/create', () => ({ status: 502, body: {} }));
    await expect(live.book(waybill)).rejects.not.toMatchObject({ code: 'conflict' });
    expect(server.calls).toHaveLength(2);
  });

  it('have one page with the labels of their carriers', async () => {
    const live = new SuperAiGateway({ ...OPTIONS, previousToken: 'token-0', baseUrl: server.baseUrl, mode: 'live' });
    server.answers.set('POST /orders/token', ({ token }) =>
      token === 'token-0' ? accepted({ token: 'a/b' }) : refused('Không tìm thấy'),
    );
    expect(await live.findLabelsUrl(['S1', 'S2'])).toBe(
      `${server.baseUrl}/v1/platform/orders/label?token=a%2Fb&size=S10`,
    );
    expect(server.calls.at(-1)?.body).toEqual({ code: ['S1', 'S2'] });
  });

  it.each([
    { status: 200, body: {} },
    { status: 429, body: { message: 'Too many requests' } },
    { status: 404, body: { error: false, message: '', data: null } },
  ])('are not refused by an answer that does not say so: $status $body', async (answer) => {
    const live = new SuperAiGateway({ ...OPTIONS, baseUrl: server.baseUrl, mode: 'live' });
    server.answers.set('POST /orders/create', () => answer);
    await expect(live.book(waybill)).rejects.toMatchObject({ code: 'unavailable' });
    expect(server.calls).toHaveLength(1);
  });

  it('of the account before are asked with its token', async () => {
    const live = new SuperAiGateway({ ...OPTIONS, previousToken: 'token-0', baseUrl: server.baseUrl, mode: 'live' });
    server.answers.set('GET /orders/info', ({ token }) =>
      token === 'token-0'
        ? accepted({ order: { carrier_id: 2, carrier_code: 'G1', status: 11, updated_at: '2026-10-18 09:00:00' } })
        : refused('Không tìm thấy'),
    );
    expect(await live.track('S0')).toEqual({
      status: 'OUT_FOR_DELIVERY',
      carrierStatus: '11',
      isMaybeAcceptance: false,
      carrierId: 2,
      carrierCode: 'G1',
      trackingUrl: 'https://donhang.ghn.vn/?order_code=G1',
      reportedAt: new Date('2026-10-18T02:00:00Z'),
    });
  });
});

it('reads only calls about the status of a parcel', () => {
  expect(gateway.readNotice(null)).toBeNull();
  expect(gateway.readNotice({ type: 'update_status' })).toBeNull();
  expect(gateway.readNotice({ type: 'update_fee', code: 'S1', status: '4' })).toBeNull();
  expect(gateway.readNotice({ type: 'update_status', code: 'S1', status: 4, weight: '1500' })).toMatchObject({
    trackingNumber: 'S1',
    weightGram: 1500,
    report: { status: 'PICKED_UP', reportedAt: null },
  });
});
