import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { SuperAiGateway } from '#modules/sales/shipping/infrastructure/superai/superai.gateway.js';
import { accepted, refused, SuperAiServer } from '#test/fakes/superai.server.js';

const server = new SuperAiServer();
let gateway: SuperAiGateway;

beforeAll(() => server.start());
afterAll(() => server.stop());
beforeEach(() => {
  server.calls.length = 0;
  server.answers.clear();
  gateway = new SuperAiGateway({ token: 'token-1', baseUrl: server.baseUrl, mode: 'simulate' });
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
});

it('needs a token for everything else', async () => {
  const without = new SuperAiGateway({ token: undefined, baseUrl: server.baseUrl, mode: 'simulate' });
  expect(without.isEnabled).toBe(false);
  await expect((async () => without.listWarehouses())()).rejects.toMatchObject({ code: 'unavailable' });
});
