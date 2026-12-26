import { afterAll, beforeAll, expect, it } from 'vitest';
import type { IValuation } from '#modules/partners/trade-in/application/valuation/queries/get-valuation/get-valuation.query.js';
import { createTradeInTestbed, customer, type IProductInput, type TradeInTestbed } from '../trade-in-testbed.js';

let bed: TradeInTestbed;
beforeAll(async () => {
  bed = await createTradeInTestbed();
});
afterAll(() => bed.app.close());

const get = (productId: number, actor = customer(1)) => bed.get(`valuation/${productId}`, actor);

it('says what the shop pays and lends for a product, in its own condition only', async () => {
  const { productId } = await bed.addModel();
  const answer = await get(productId);
  expect(answer.status).toBe(200);
  expect(answer.headers['cache-control']).toBe('private, no-store');
  const valuation = answer.body as IValuation;
  expect(valuation).toMatchObject({
    product: { id: productId, listPriceVnd: 2_777_778, memberPriceVnd: 2_500_000 },
    buyback: { estimateVnd: 2_075_000, manualReview: null },
    pawn: {
      amountVnd: 1_250_000,
      simulation: [
        { days: 7, owedVnd: 1_276_487 },
        { days: 15, owedVnd: 1_307_447 },
        { days: 30, owedVnd: 1_367_534 },
      ],
    },
    conditions: { preowned: { buyback: { estimateVnd: null }, pawn: { amountVnd: null, simulation: [] } } },
  });
  expect(valuation.conditions.new).toEqual({ buyback: valuation.buyback, pawn: valuation.pawn });
});

it('of a used product says nothing about a new one', async () => {
  const familyId = await bed.addFamily();
  const used = await bed.addProduct({ familyId, itemType: 'preowned', sellingPriceVnd: 1_000_000 });
  expect((await get(used)).body).toMatchObject({
    buyback: { estimateVnd: 800_000 },
    conditions: { new: { buyback: { estimateVnd: null } }, preowned: { buyback: { estimateVnd: 800_000 } } },
  });
});

it('gives no price the owner did not approve', async () => {
  const { productId } = await bed.addModel({ isPriceApproved: false });
  expect((await get(productId)).body).toMatchObject({
    buyback: { estimateVnd: null, manualReview: 'reference_not_approved' },
    pawn: { amountVnd: null, manualReview: 'reference_not_approved' },
  });
});

it('is for signed-in customers, and only of products the shop shows', async () => {
  const { productId } = await bed.addModel();
  expect((await get(productId, {})).status).toBe(401);
  const hidden: IProductInput = { isArchived: true };
  expect((await get((await bed.addModel(hidden)).productId)).status).toBe(404);
  expect((await get(2_000_000_000)).status).toBe(404);
});

it('matches a condition with the product sold in it, for everybody, and never tells a cost', async () => {
  const { familyId, productId } = await bed.addModel();
  const match = (body: object) => bed.post('condition-cases/match', {}, body);
  const answer = await match({ modelFamilyId: familyId, itemTypeKey: 'new', conditionNodeIds: [] });
  expect(answer.status).toBe(200);
  expect(answer.body).toEqual({
    modelFamilyId: familyId,
    itemTypeKey: 'new',
    conditionNodeIds: [],
    labels: [],
    otherCondition: '',
    productId,
    salePriceVnd: 2_500_000,
    approvedAt: expect.any(String) as string,
    capturedAt: expect.any(String) as string,
  });
  const unknown = { productId: null, salePriceVnd: null, approvedAt: null };
  expect((await match({ modelFamilyId: familyId, itemTypeKey: 'preowned' })).body).toMatchObject(unknown);
  const described = { modelFamilyId: familyId, itemTypeKey: 'new', otherCondition: 'Thiếu tay' };
  expect((await match(described)).body).toMatchObject(unknown);
  expect((await match({ modelFamilyId: 2_000_000_000 })).status).toBe(400);
});
