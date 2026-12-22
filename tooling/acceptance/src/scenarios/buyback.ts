import { OFFERED_MODEL, SKU, uploadPhotos, video } from './fixtures.ts';
import { type IScenario } from './scenario.interface.ts';

/** The shop buys a model from a customer: estimate, offer, inspection, agreement, payout, and a refused one. */
export const buyback: IScenario = {
  name: '08-buyback',
  visitors: ['admin', 'staff', 'customer', 'stranger'],
  run: async (shop) => {
    const estimate = { referenceProductId: await shop.productId(SKU.service), referenceCondition: 'new' };
    await shop.post('guest', '/api/buyback/estimate', estimate);
    await shop.post('customer', '/api/buyback/estimate', estimate);
    await shop.post('customer', '/api/buyback/estimate', {});

    const photos = await uploadPhotos(shop, 'customer', 'buyback', [11, 12, 13]);
    const clip = await shop.upload('customer', 'buyback', video());
    const request = {
      requestKey: 'acceptance-buyback',
      asset: OFFERED_MODEL,
      evidenceIds: [...photos, clip],
      confirmations: true,
    };
    await shop.post('customer', '/api/buyback', { ...request, evidenceIds: photos.slice(1) });
    await shop.post('customer', '/api/buyback', { ...request, confirmations: false });
    await shop.post('stranger', '/api/buyback', request);
    const created = await shop.post('customer', '/api/buyback', request);
    await shop.post('customer', '/api/buyback', request);
    const id = created.number('data.id');
    const [mine, admin] = [`/api/buyback/${id}`, `/api/admin/buyback/${id}`];
    for (const visitor of ['guest', 'stranger', 'customer'] as const) await shop.get(visitor, mine);
    for (const visitor of ['guest', 'stranger', 'staff', 'customer', 'admin'] as const)
      await shop.get(visitor, `/api/evidence/${photos[0] ?? 0}`);

    let version = created.number('data.version');
    const act = async (as: 'customer' | 'admin', body: object) => {
      const path = `${as === 'admin' ? admin : mine}/actions`;
      const answer = await shop.post(as, path, { expectedVersion: version, ...body });
      if (answer.status === 200) version = answer.number('data.version');
    };
    const offer = { action: 'preliminary_offer', amountVnd: 400_000, details: 'Báo giá theo ảnh' };
    await shop.post('staff', `${admin}/actions`, { ...offer, expectedVersion: version });
    await shop.post('customer', `${mine}/actions`, { ...offer, expectedVersion: version });
    await act('admin', { ...offer, expectedVersion: 99 });
    await act('admin', offer);
    await act('customer', { action: 'send_item', inboundReference: 'ACCEPTANCE-INBOUND', inboundCod: true });
    await act('customer', { action: 'send_item', inboundReference: 'ACCEPTANCE-INBOUND', inboundCod: false });
    await act('admin', { action: 'received', details: 'Khiên xước hơn trong ảnh', handoverVerified: true });
    const final = { action: 'final_offer', amountVnd: 350_000, details: 'Giảm vì khiên xước' };
    await act('admin', final);
    await act('admin', {
      ...final,
      inspectionEvidenceIds: [await shop.upload('admin', 'buyback_inspection', video())],
    });
    const payout = {
      amountVnd: 350_000,
      externalReference: 'ACCEPTANCE-BUYBACK-PAYOUT',
      details: 'Đã chuyển khoản cho khách',
      moneyVerified: true,
    };
    const pay = (body: object) =>
      shop.post('admin', `${admin}/payout`, { ...payout, expectedVersion: version, ...body });
    await pay({});
    await act('customer', { action: 'accept', expectedVersion: 1 });
    await act('customer', { action: 'accept' });
    await pay({ amountVnd: 349_999 });
    await pay({ moneyVerified: false });
    await pay({});
    await pay({});
    await shop.get('customer', mine);
    await shop.get('customer', '/api/buyback');
    await shop.get('stranger', '/api/buyback');
    await shop.get('admin', admin);
    await shop.get('admin', '/api/admin/buyback');
  },
};
