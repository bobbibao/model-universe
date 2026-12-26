import type { INestApplication } from '@nestjs/common';
import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { IDeliverySetup } from '#modules/sales/shipping/application/settings/queries/get-delivery-setup/get-delivery-setup.query.js';
import type { ICarrierQuote } from '#modules/sales/shipping/domain/quotes/carrier-quote.js';
import {
  type ISuperAiOptions,
  SUPERAI_OPTIONS,
} from '#modules/sales/shipping/infrastructure/superai/superai-options.interface.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CARTONS } from '#test/fakes/cartons.js';
import { addProduct } from '#test/fakes/product-rows.js';
import { accepted, SuperAiServer } from '#test/fakes/superai.server.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { startApi } from '#test/support/test-apps.js';

const admin: IActor = { userId: 1, role: 'ADMIN' };
const staff: IActor = { userId: 2, role: 'STAFF' };
const address = {
  provinceCode: '1',
  provinceName: 'Thành phố Hà Nội',
  districtCode: '2',
  districtName: 'Quận Ba Đình',
  communeCode: '3',
  communeName: 'Phường Kim Mã',
  street: '12 Kim Mã',
};
const origin = {
  warehouseCode: 'WH-1',
  provinceName: 'Thành phố Hồ Chí Minh',
  districtName: 'Quận 3',
  defaultPackage: { weightGram: 1200, lengthCm: 40, widthCm: 30, heightCm: 15 },
};

interface IOffer {
  readonly feeVnd: number;
  readonly carrier: ICarrierQuote | null;
  readonly options: readonly ICarrierQuote[];
  readonly source: string;
  readonly parcels: number;
}

const server = new SuperAiServer();
const superAi: { -readonly [K in keyof ISuperAiOptions]: ISuperAiOptions[K] } = {
  token: undefined,
  previousToken: undefined,
  baseUrl: '',
  mode: 'simulate',
};
let app: INestApplication<App>;
let kitId: number;
let heavyId: number;

beforeAll(async () => {
  superAi.baseUrl = (await server.start()).baseUrl;
  app = await startApi({ override: (builder) => builder.overrideProvider(SUPERAI_OPTIONS).useValue(superAi) });
  const sequelize = app.get(Sequelize);
  kitId = await addProduct(sequelize, {
    packaging: JSON.stringify({
      lengthCm: 32,
      widthCm: 20,
      heightCm: 8,
      weightGram: 400,
      fragile: true,
      orientation: 'flat',
    }),
  });
  heavyId = await addProduct(sequelize, {
    packaging: JSON.stringify({
      lengthCm: 30,
      widthCm: 20,
      heightCm: 10,
      weightGram: 4000,
      fragile: false,
      orientation: 'any',
    }),
  });
});
afterAll(async () => {
  await app.close();
  await server.stop();
});

const call = async <T>(
  method: 'get' | 'post' | 'put',
  path: string,
  {
    body,
    status = 200,
    actor = admin,
  }: { readonly body?: object; readonly status?: number; readonly actor?: IActor } = {},
): Promise<T> => {
  const response = await request(app.getHttpServer())[method](`/api/v1/${path}`).set(signedInAs(actor)).send(body);
  expect(response.status, JSON.stringify(response.body)).toBe(status);
  return response.body as T;
};
const quote = (items: readonly { readonly productId: number; readonly quantity: number }[], status = 200) =>
  call<IOffer>('post', 'cart/delivery', { body: { items, address }, status });

describe('without a carrier', () => {
  it('cannot plan a parcel until the shop has cartons', async () => {
    expect(await quote([{ productId: kitId, quantity: 1 }], 409)).toMatchObject({ reason: 'PACKING_REVIEW' });
    await call('put', 'admin/shipping/cartons', { body: { ...CARTONS[0], outerLengthCm: 5 }, status: 400 });
    for (const carton of CARTONS) await call('put', 'admin/shipping/cartons', { body: carton });
    const changed = await call<object[]>('put', 'admin/shipping/cartons', { body: { ...CARTONS[0], name: 'Nhỏ' } });
    expect(changed).toHaveLength(CARTONS.length);
    expect(changed[0]).toMatchObject({ code: 'C-SD', name: 'Nhỏ', isActive: true });
  });

  it('estimates the fee by the billed weight and splits an order over the weight limit', async () => {
    // A carton of 40 × 28 × 16 cm bills 3,584 g at 5,000 cm³ a kg: 22,000 VND and 7 started steps of 500 g.
    expect(await quote([{ productId: kitId, quantity: 1 }])).toEqual({
      feeVnd: 57_000,
      carrier: null,
      options: [],
      source: 'estimate',
      parcels: 1,
    });
    const { parcels } = await quote([{ productId: heavyId, quantity: 7 }]);
    expect(parcels).toBeGreaterThanOrEqual(2);
  });
});

describe('the settings', () => {
  it('belong to the admin', async () => {
    await call('get', 'admin/shipping/setup', { status: 403, actor: staff });
    await call('put', 'admin/shipping/origin', { body: origin, status: 403, actor: staff });
  });

  it('let customers collect at the warehouse until there is a showroom', async () => {
    expect(await call('get', 'shipping/showroom')).toEqual({ showroom: null });
    await call('put', 'admin/shipping/origin', { body: { ...origin, address: '1 Võ Văn Tần', phone: '0901234567' } });
    expect(await call('get', 'shipping/showroom')).toMatchObject({
      showroom: { name: 'MODEL universe', address: '1 Võ Văn Tần', city: 'Thành phố Hồ Chí Minh', leadHours: 24 },
    });
    const showroom = { name: 'Model Universe', address: '2 Lê Lợi', city: 'Đà Nẵng', phone: '0901234567' };
    await call('put', 'admin/shipping/showroom', { body: { ...showroom, phone: 'gọi shop' }, status: 400 });
    await call('put', 'admin/shipping/showroom', { body: showroom });
    expect(await call('get', 'shipping/showroom')).toMatchObject({ showroom });
  });

  it('keep the limits of every carrier', async () => {
    const { packing } = await call<{ packing: { settings: object; carriers: { key: string }[]; fallback: object } }>(
      'get',
      'admin/shipping/setup',
    );
    const carriers = packing.carriers.map((rule) => (rule.key === '10' ? { ...rule, verified: true } : rule));
    const saved = await call<typeof packing>('put', 'admin/shipping/packing', { body: { ...packing, carriers } });
    expect(saved.carriers).toContainEqual(
      expect.objectContaining({ key: '10', verified: true, volumetricDivisor: 6000 }),
    );
    const others = carriers.filter(({ key }) => key !== 'default');
    await call('put', 'admin/shipping/packing', { body: { ...packing, carriers: others }, status: 400 });
    const none = { ...packing, settings: { ...packing.settings, maxParcelsPerOrder: 0 } };
    await call('put', 'admin/shipping/packing', { body: none, status: 400 });
  });
});

describe('with SuperAI', () => {
  beforeAll(() => {
    superAi.token = 'token-1';
    server.answers.set('GET /areas/province', () => accepted([{ code: 1, name: 'Thành phố Hà Nội' }]));
    server.answers.set('GET /areas/district', () => accepted([{ code: 2, name: 'Quận Ba Đình' }]));
    server.answers.set('GET /areas/commune', () => accepted([{ code: 3, name: 'Phường Kim Mã' }]));
    server.answers.set('GET /warehouses', () =>
      accepted({
        warehouses: [
          {
            code: 'WH-1',
            name: 'Kho chính',
            formatted_address: '1 Võ Văn Tần',
            district_name: 'Quận 3',
            province_name: 'Thành phố Hồ Chí Minh',
            status: '1',
          },
          { code: 'WH-2', name: 'Kho cũ', status: '0' },
        ],
      }),
    );
    server.answers.set('POST /orders/price', ({ body }) => {
      const weight = Number(body?.weight);
      const row = (carrier_id: number, carrier_name: string, shipment_fee: number) => ({
        carrier_id,
        carrier_name,
        shipment_fee,
        insurance_fee: Number(body?.value) * 0.005,
        estimated_delivery: 'Khoảng 2 - 3 ngày',
      });
      return accepted({
        services: [
          row(10, 'SPX Express', 15_000 + 3000 * Math.ceil(weight / 1000)),
          row(2, 'GHN', 20_000 + 2000 * Math.ceil(weight / 500)),
        ],
      });
    });
  });

  it('describes the chosen warehouse itself and refuses a closed one', async () => {
    expect(await call('put', 'admin/shipping/origin', { body: { ...origin, provinceName: 'typed' } })).toMatchObject({
      warehouseName: 'Kho chính',
      provinceName: 'Thành phố Hồ Chí Minh',
      viewConfig: '1',
      autoCreate: true,
    });
    const closed = { body: { ...origin, warehouseCode: 'WH-2' }, status: 400 };
    expect(await call('put', 'admin/shipping/origin', closed)).toMatchObject({ reason: 'WAREHOUSE_INVALID' });
    const { carrier } = await call<IDeliverySetup>('get', 'admin/shipping/setup');
    expect(carrier).toMatchObject({
      isEnabled: true,
      mode: 'simulate',
      warehouses: [{ code: 'WH-1' }, { code: 'WH-2' }],
    });
  });

  it('offers the cheapest carrier, billed by the limits of each, and keeps the prices for a while', async () => {
    const offer = await quote([{ productId: kitId, quantity: 1 }]);
    // SPX bills 40 × 28 × 16 cm at 6,000 cm³ a kg: 2,987 g. GHN has the default 5,000: 3,584 g.
    expect(offer).toMatchObject({
      feeVnd: 29_000,
      source: 'superai',
      parcels: 1,
      carrier: { carrierId: 10, shipmentFeeVnd: 24_000, insuranceFeeVnd: 5000 },
      options: [{ carrierId: 10 }, { carrierId: 2, shipmentFeeVnd: 36_000 }],
    });
    const asked = server.calls.length;
    expect(await quote([{ productId: kitId, quantity: 1 }])).toEqual(offer);
    expect(server.calls).toHaveLength(asked);
  });

  it('says so when no carrier goes there', async () => {
    server.answers.set('POST /orders/price', () => accepted({ services: [] }));
    expect(await quote([{ productId: heavyId, quantity: 1 }], 409)).toMatchObject({ reason: 'NO_CARRIER' });
  });
});
