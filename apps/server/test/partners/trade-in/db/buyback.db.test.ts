import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type {
  IBuybackSummary,
  IBuybackView,
} from '#modules/partners/trade-in/application/buybacks/queries/buyback.view.js';
import type { IUnitEstimate } from '#modules/partners/trade-in/application/buybacks/queries/estimate-unit/estimate-unit.query.js';
import { LISTING_CHECKS } from '#modules/partners/trade-in/domain/listing-qc.js';
import {
  admin,
  ADMIN_ID,
  asset,
  createTradeInTestbed,
  customer,
  finance,
  staff,
  type TradeInTestbed,
} from '../trade-in-testbed.js';

let bed: TradeInTestbed;
/** S = 2,500,000 VND, so the shop pays 2,075,000. */
let model: { familyId: number; productId: number };
beforeAll(async () => {
  bed = await createTradeInTestbed();
  model = await bed.addModel({ isArchived: true });
});
afterAll(() => bed.app.close());

const ALL_CHECKS = Object.fromEntries(LISTING_CHECKS.map((check) => [check, true]));
const countOf = async (table: string, condition: string) => {
  const [row] = await bed.select<{ count: number }>(
    `SELECT count(*)::integer AS count FROM ${table} WHERE ${condition}`,
  );
  return row!.count;
};
/** A request whose final offer the customer accepted. */
const acceptedBuyback = async (changed: object = {}): Promise<IBuybackView> => {
  const submitted = await bed.submitBuyback(await bed.newCustomer(), {
    referenceProductId: model.productId,
    ...changed,
  });
  const offered = await bed.offerFinal(await bed.inspectBuyback(submitted));
  return bed.buybackAct(offered, { action: 'accept' });
};
const paidBuyback = async (changed: object = {}): Promise<IBuybackView> => {
  const accepted = await acceptedBuyback(changed);
  return bed.buybackStaff(accepted, bed.transfer(accepted.finalOffer!.amountVnd), 'payout');
};

it('a unit is not sent in before the owner approved the policy', async () => {
  const quoted = await bed.buybackStaff(
    await bed.submitBuyback(await bed.newCustomer(), { referenceProductId: model.productId }),
    { action: 'preliminary_offer', details: 'Theo ảnh' },
  );
  const answer = await bed.post(`buyback/${quoted.id}/actions`, customer(quoted.userId), {
    expectedVersion: quoted.version,
    action: 'send_item',
    inboundReference: 'VD-001',
    inboundCod: false,
  });
  expect(answer.status).toBe(409);
  expect(answer.body).toMatchObject({ reason: 'POLICY_APPROVAL_REQUIRED' });
  await bed.approvePolicy('buyback');
});

describe('an estimate', () => {
  const estimate = async (body: object) => {
    const answer = await bed.post('buyback/estimate', customer(1), body);
    expect(answer.status).toBe(200);
    return answer.body as IUnitEstimate;
  };

  it('is what the shop pays for the product it sells for S', async () => {
    expect(await estimate({ modelFamilyId: model.familyId, itemTypeKey: 'new' })).toMatchObject({
      conditionCase: { productId: model.productId, salePriceVnd: 2_500_000 },
      referenceProduct: { id: model.productId, priceVnd: 2_500_000 },
      estimate: { estimateVnd: 2_075_000, manualReview: null },
    });
  });

  it('needs an admin when the shop does not sell that combination, or did not approve its price', async () => {
    expect(await estimate({ modelFamilyId: model.familyId, itemTypeKey: 'preowned' })).toMatchObject({
      referenceProduct: null,
      estimate: { estimateVnd: null, manualReview: 'no_reference_price' },
    });
    const draft = await bed.addModel({ isPriceApproved: false });
    expect(await estimate({ referenceProductId: draft.productId })).toMatchObject({
      estimate: { estimateVnd: null, manualReview: 'reference_not_approved' },
    });
  });

  describe('of a unit like a product without a model', () => {
    const estimateLike = (referenceProductId: number, referenceCondition: 'new' | 'preowned') =>
      estimate({ referenceProductId, referenceCondition });

    it('takes S of a used one for a used unit, and S for a new one', async () => {
      const productId = await bed.addProduct({ preownedPriceVnd: 1_000_000 });
      expect(await estimateLike(productId, 'preowned')).toMatchObject({
        conditionCase: { modelFamilyId: null, itemTypeKey: 'preowned', productId, salePriceVnd: 1_000_000 },
        referenceProduct: { id: productId, priceVnd: 1_000_000 },
        estimate: { referencePriceVnd: 1_000_000, estimateVnd: 800_000, manualReview: null },
      });
      expect(await estimateLike(productId, 'new')).toMatchObject({
        conditionCase: { salePriceVnd: 2_500_000 },
        estimate: { estimateVnd: 2_075_000 },
      });
    });

    it('promises nothing for a used unit until staff enter S of a used one', async () => {
      const productId = await bed.addProduct();
      expect(await estimateLike(productId, 'preowned')).toMatchObject({
        conditionCase: { productId, salePriceVnd: null, approvedAt: null },
        estimate: { estimateVnd: null, manualReview: 'no_reference_price' },
      });
    });

    it('takes S of a product that is used itself', async () => {
      const productId = await bed.addProduct({ itemType: 'preowned', sellingPriceVnd: 1_000_000 });
      expect(await estimateLike(productId, 'preowned')).toMatchObject({
        conditionCase: { salePriceVnd: 1_000_000 },
        estimate: { estimateVnd: 800_000, manualReview: null },
      });
    });

    it('is also what a request is stored and paid with', async () => {
      const referenceProductId = await bed.addProduct({ preownedPriceVnd: 1_000_000 });
      const submitted = await bed.submitBuyback(await bed.newCustomer(), {
        referenceProductId,
        referenceCondition: 'preowned',
      });
      expect(submitted).toMatchObject({
        referenceCondition: 'preowned',
        conditionCaseStatus: 'resolved',
        estimate: { referencePriceVnd: 1_000_000, estimateVnd: 800_000 },
      });
      expect(await bed.offerFinal(await bed.inspectBuyback(submitted))).toMatchObject({
        finalOffer: { amountVnd: 800_000, basis: 'formula' },
      });
    });
  });

  it('refuses a model nobody knows', async () => {
    expect((await bed.post('buyback/estimate', customer(1), { modelFamilyId: 2_000_000_000 })).status).toBe(400);
  });
});

describe('a request', () => {
  it('is somebody’s own: a 404 for others before anything else, a 403 for staff and a 401 for guests', async () => {
    const userId = await bed.newCustomer();
    const { id } = await bed.submitBuyback(userId, { referenceProductId: model.productId });
    const other = customer(await bed.newCustomer());
    expect((await bed.get(`buyback/${id}`, other)).status).toBe(404);
    // The version is wrong as well; that must not tell the other person that the request exists.
    const step = { expectedVersion: 99, action: 'cancel', details: 'Thử' };
    expect((await bed.post(`buyback/${id}/actions`, other, step)).status).toBe(404);
    expect((await bed.post(`buyback/${id}/actions`, customer(userId), step)).status).toBe(409);
    expect((await bed.get(`admin/buyback/${id}`, staff)).status).toBe(403);
    expect((await bed.get(`admin/buyback/${id}`, customer(userId))).status).toBe(403);
    expect((await bed.get('buyback', {})).status).toBe(401);
    const own = (await bed.get('buyback', customer(userId))).body as IBuybackSummary[];
    expect(own.map((request) => request.id)).toEqual([id]);
    const all = (await bed.get('admin/buyback', admin)).body as IBuybackSummary[];
    expect(all.map((request) => request.id)).toEqual(all.map((request) => request.id).toSorted((a, b) => b - a));
  });

  it('is stored once for one key, also when both arrive together, and the key names no other unit', async () => {
    const userId = await bed.newCustomer();
    const body = await bed.buybackBody(userId, { referenceProductId: model.productId });
    const key = `buyback-key-${userId}`;
    const answers = await Promise.all([1, 2].map(() => bed.post('buyback', customer(userId), body, key)));
    expect(answers.map(({ status }) => status)).toContain(201);
    await bed.run('TRUNCATE platform.idempotency_key');
    const again = await bed.post('buyback', customer(userId), body, key);
    expect(again.status).toBe(201);
    expect(await countOf('trade_in.buyback_request', `user_id = ${userId}`)).toBe(1);
    await bed.run('TRUNCATE platform.idempotency_key');
    const other = { ...body, seriousDamage: true };
    expect((await bed.post('buyback', customer(userId), other, key)).status).toBe(409);
  });

  it('keeps the price it was quoted with and tells staff about it', async () => {
    await bed.takeEvents();
    const request = await bed.submitBuyback(await bed.newCustomer(), { referenceProductId: model.productId });
    expect(request).toMatchObject({
      status: 'submitted',
      version: 0,
      code: `TM${request.id}`,
      conditionCaseStatus: 'resolved',
      estimate: { estimateVnd: 2_075_000, manualReview: null, ruleVersion: 'buyback-margin-2026-10-26' },
      referenceProduct: { id: model.productId, priceVnd: 2_500_000 },
      evidence: [{}, {}, {}, { mimeType: 'video/mp4' }],
    });
    expect(request).not.toHaveProperty('customer');
    expect(await bed.takeEvents()).toMatchObject([
      { type: 'tradeIn.Requested.v1', service: 'buyback', requestId: request.id, needsConditionDecision: false },
    ]);
    expect(await bed.buybackOf(request.id)).toMatchObject({ customer: { id: request.userId }, listing: null });
  });

  it('waits for a video, and for close-ups of the issues the customer named', async () => {
    const userId = await bed.newCustomer();
    const request = await bed.submitBuyback(userId, {
      evidenceIds: await bed.addPhotos(userId, 'buyback'),
      declaredIssues: [{ type: 'broken_part', quantity: 1 }],
      referenceProductId: model.productId,
    });
    expect(request).toMatchObject({ status: 'need_more_evidence', estimate: { manualReview: 'issues_declared' } });
    expect(request.evidenceRequest?.split('\n')).toHaveLength(2);
    const video = await bed.addEvidence(userId, 'buyback', { mimeType: 'video/mp4' });
    expect(await bed.buybackAct(request, { action: 'add_evidence', evidenceIds: [video] })).toMatchObject({
      status: 'submitted',
      evidence: [{}, {}, {}, { id: video }],
    });
  });

  it('needs three different photos of the customer’s own', async () => {
    const userId = await bed.newCustomer();
    const same = await Promise.all([1, 2, 3].map(() => bed.addEvidence(userId, 'buyback', { sha256: 'same' })));
    const answer = await bed.post('buyback', customer(userId), await bed.buybackBody(userId, { evidenceIds: same }));
    expect(answer.status).toBe(400);
    expect(answer.body).toMatchObject({ reason: 'TRADE_IN_PHOTOS_INVALID' });
    const foreign = await bed.addPhotos(await bed.newCustomer(), 'buyback');
    const body = await bed.buybackBody(userId, { evidenceIds: foreign });
    expect((await bed.post('buyback', customer(userId), body)).status).toBe(404);
    expect(await countOf('trade_in.buyback_request', `user_id = ${userId}`)).toBe(0);
  });

  it.each<[string, object]>([
    ['two files', { evidenceIds: [1, 2] }],
    ['a file twice', { evidenceIds: [1, 1, 2] }],
    ['no confirmation', { confirmations: false }],
    ['an issue nobody described', { declaredIssues: [{ type: 'other', quantity: 1 }] }],
    ['an unknown state', { asset: { ...asset, assemblyState: 'broken' } }],
  ])('is refused with %s', async (_, wrong) => {
    const userId = await bed.newCustomer();
    expect((await bed.post('buyback', customer(userId), await bed.buybackBody(userId, wrong))).status).toBe(400);
  });
});

describe('from the first offer to the sale', () => {
  it('pays the exact accepted amount once, and takes the unit into stock after its review', async () => {
    const submitted = await bed.submitBuyback(await bed.newCustomer(), { referenceProductId: model.productId });
    await bed.takeEvents();
    const inspected = await bed.inspectBuyback(submitted);
    expect(inspected).toMatchObject({
      status: 'inspecting',
      preliminaryOffer: { amountVnd: 2_075_000, basis: 'formula' },
      policyVersion: 1,
    });
    const offered = await bed.offerFinal(inspected);
    expect(offered).toMatchObject({
      status: 'awaiting_acceptance',
      finalOffer: { amountVnd: 2_075_000, basis: 'formula' },
      comparison: { newIssueCount: 0, deductionDifferenceVnd: 0 },
      inspectionEvidence: [{ mimeType: 'video/mp4' }],
    });
    expect(await bed.takeEvents()).toMatchObject([
      { type: 'tradeIn.BuybackOffered.v1', stage: 'preliminary', amountVnd: 2_075_000, earlierVnd: null },
      { type: 'tradeIn.BuybackReceived.v1', expectedVnd: 2_075_000 },
      { type: 'tradeIn.BuybackOffered.v1', stage: 'final', amountVnd: 2_075_000, earlierVnd: 2_075_000 },
    ]);
    const accepted = await bed.buybackAct(offered, { action: 'accept' });

    const payout = `admin/buyback/${accepted.id}/payout`;
    const wrong = await bed.post(payout, admin, { expectedVersion: accepted.version, ...bed.transfer(2_074_999) });
    expect(wrong.status).toBe(409);
    const transfer = { expectedVersion: accepted.version, ...bed.transfer(2_075_000) };
    const answers = await Promise.all([1, 2].map(() => bed.post(payout, admin, transfer)));
    expect(answers.map(({ status }) => status)).toEqual([200, 200]);
    expect(await countOf('trade_in.buyback_payout', `buyback_request_id = ${accepted.id}`)).toBe(1);
    const paid = answers[0]!.body as IBuybackView;
    expect(paid).toMatchObject({
      status: 'completed',
      payout: { amountVnd: 2_075_000, direction: 'shop_pays', externalReference: transfer.externalReference },
    });
    const second = { expectedVersion: paid.version, ...bed.transfer(2_075_000) };
    expect((await bed.post(payout, admin, second)).status).toBe(409);
    expect(await bed.takeEvents()).toMatchObject([
      {
        ...{ type: 'tradeIn.BuybackPaid.v1', requestId: accepted.id, amountVnd: 2_075_000 },
        externalReference: transfer.externalReference,
      },
    ]);

    const intake = { productId: model.productId, details: 'Nhập kho', actualPhotosVerified: true };
    const early = await bed.post(`admin/buyback/${paid.id}/intake`, admin, {
      expectedVersion: paid.version,
      ...intake,
    });
    expect(early.body).toMatchObject({ reason: 'QC_REQUIRED' });
    const { stock } = await bed.productOf(model.productId);
    const reviewed = await bed.buybackStaff(
      paid,
      { productId: model.productId, details: 'Đạt', checks: ALL_CHECKS },
      'qc',
    );
    expect(reviewed.review).toMatchObject({ result: 'passed', failed: [], reviewerUserId: ADMIN_ID });
    const stocked = await bed.buybackStaff(reviewed, intake, 'intake');
    // The answer of a repeated intake is the same, and nothing is counted twice.
    await bed.buybackStaff({ ...stocked, version: reviewed.version }, intake, 'intake');
    expect(await bed.productOf(model.productId)).toMatchObject({
      stock: Number(stock) + 1,
      import_price_vnd: 2_075_000,
      is_archived: true,
    });
    expect(await bed.stockMovementsOf('buyback', paid.id)).toEqual([{ productId: model.productId, change: 1 }]);
    const published = await bed.buybackStaff(stocked, {}, 'publish');
    expect(published.listing).toMatchObject({ id: model.productId, isArchived: false });
    expect(published.events.map(({ action }) => action)).toEqual([
      'submitted',
      'preliminary_offer',
      'send_item',
      'received',
      'final_offer',
      'accept',
      'payout',
      'qc_passed',
      'intake',
      'published',
    ]);
    await bed.run('UPDATE products.product SET is_archived = true WHERE id = :id', { id: model.productId });
  });

  it('a review counts only for the product as it was reviewed', async () => {
    const paid = await paidBuyback();
    const failed = await bed.buybackStaff(paid, { productId: model.productId, details: 'Thiếu ảnh', checks: {} }, 'qc');
    expect(failed.review).toMatchObject({ result: 'failed' });
    // What the server knows itself is met without a tick.
    expect(failed.review!.failed).toEqual(['QC03', 'QC04', 'QC05', 'QC09', 'QC11', 'QC12', 'QC13', 'QC14', 'QC15']);
    const review = { productId: model.productId, details: 'Đạt', checks: ALL_CHECKS };
    const passed = await bed.buybackStaff(failed, review, 'qc');
    await bed.run('UPDATE products.product SET condition_note = :note WHERE id = :id', {
      note: `Sửa sau khi duyệt ${paid.id}`,
      id: model.productId,
    });
    const answer = await bed.post(`admin/buyback/${paid.id}/intake`, admin, {
      expectedVersion: passed.version,
      productId: model.productId,
      details: 'Nhập kho',
      actualPhotosVerified: true,
    });
    expect(answer.status).toBe(409);
    expect(answer.body).toMatchObject({ reason: 'QC_REQUIRED' });
  });

  it('a bank reference pays one request only', async () => {
    const [one, other] = [await acceptedBuyback(), await acceptedBuyback()];
    const transfer = bed.transfer(2_075_000);
    await bed.buybackStaff(one, transfer, 'payout');
    const answer = await bed.post(`admin/buyback/${other.id}/payout`, admin, {
      expectedVersion: other.version,
      ...transfer,
    });
    expect(answer.status).toBe(409);
    expect(answer.body).toMatchObject({ reason: 'PAYMENT_REFERENCE_REUSED' });
    expect((await bed.buybackOf(other.id)).status).toBe('awaiting_payout');
  });

  it('needs the recording of the inspection before the final offer', async () => {
    const inspected = await bed.inspectBuyback(
      await bed.submitBuyback(await bed.newCustomer(), { referenceProductId: model.productId }),
    );
    const answer = await bed.post(`admin/buyback/${inspected.id}/actions`, admin, {
      expectedVersion: inspected.version,
      action: 'final_offer',
      details: 'Sau kiểm hàng',
    });
    expect(answer.status).toBe(409);
    expect(answer.body).toMatchObject({ reason: 'INSPECTION_EVIDENCE_REQUIRED' });
  });

  it('an unknown unit gets the price of an admin, and issues found later are counted', async () => {
    const submitted = await bed.submitBuyback(await bed.newCustomer(), {});
    expect(submitted).toMatchObject({ conditionCase: null, estimate: { manualReview: 'no_reference_price' } });
    const unpriced = await bed.post(`admin/buyback/${submitted.id}/actions`, admin, {
      expectedVersion: 0,
      action: 'preliminary_offer',
      details: 'Theo ảnh',
    });
    expect(unpriced.status).toBe(400);
    expect(unpriced.body).toMatchObject({ reason: 'MANUAL_PRICE_REQUIRED' });
    const inspected = await bed.inspectBuyback(submitted, 900_000);
    const offered = await bed.offerFinal(inspected, {
      amountVnd: 700_000,
      inspectedIssues: [{ type: 'broken_part', quantity: 2 }],
    });
    expect(offered).toMatchObject({
      preliminaryOffer: { amountVnd: 900_000, basis: 'manual' },
      finalOffer: { amountVnd: 700_000, basis: 'manual' },
      comparison: { newIssueCount: 2, resolvedIssueCount: 0 },
    });
  });

  it('a new final offer replaces the one the customer disputed', async () => {
    const offered = await bed.offerFinal(
      await bed.inspectBuyback(
        await bed.submitBuyback(await bed.newCustomer(), { referenceProductId: model.productId }),
      ),
    );
    const disputed = await bed.buybackAct(offered, { action: 'request_review', details: 'Khớp không lỏng' });
    expect(disputed).toMatchObject({ status: 'reinspection_requested', reviewRequest: 'Khớp không lỏng' });
    const again = await bed.offerFinal(disputed, { amountVnd: 2_100_000 });
    const old = await bed.post(`buyback/${offered.id}/actions`, customer(offered.userId), {
      expectedVersion: offered.version,
      action: 'accept',
    });
    expect(old.status).toBe(409);
    expect(old.body).toMatchObject({ reason: 'BUYBACK_STATE_CHANGED' });
    expect(await bed.buybackAct(again, { action: 'accept' })).toMatchObject({
      status: 'awaiting_payout',
      finalOffer: { amountVnd: 2_100_000, basis: 'manual' },
    });
  });

  it('a refused unit goes back once the customer agreed how', async () => {
    const offered = await bed.offerFinal(
      await bed.inspectBuyback(
        await bed.submitBuyback(await bed.newCustomer(), { referenceProductId: model.productId }),
      ),
    );
    const refused = await bed.buybackAct(offered, { action: 'reject', details: 'Giá thấp' });
    const terms = await bed.buybackStaff(refused, { action: 'return_offer', details: 'Khách trả 30.000 đ phí gửi' });
    const dispatch = { action: 'return_dispatched', inboundReference: 'VD-TRA-1', handoverVerified: true };
    const early = await bed.post(`admin/buyback/${terms.id}/actions`, admin, {
      expectedVersion: terms.version,
      ...dispatch,
    });
    expect(early.status).toBe(409);
    const agreed = await bed.buybackAct(terms, { action: 'accept_return' });
    expect(await bed.buybackStaff(agreed, dispatch)).toMatchObject({
      status: 'cancelled',
      returnTerms: { accepted: true, tracking: 'VD-TRA-1' },
    });
  });
});

describe('a unit in a condition the shop does not sell yet', () => {
  let nodeId = 0;
  let groupId = 0;
  beforeAll(async () => {
    groupId = await bed.addCondition('Hộp', null, false);
    nodeId = await bed.addCondition('Móp hộp', groupId);
  });
  const submitPreowned = async (familyId: number, changed: object = {}) =>
    bed.submitBuyback(await bed.newCustomer(), {
      modelFamilyId: familyId,
      itemTypeKey: 'preowned',
      conditionNodeIds: [nodeId],
      ...changed,
    });

  it('gets a product and a price from an admin, which the next customer sees at once', async () => {
    const { familyId, productId } = await bed.addModel();
    const pending = await submitPreowned(familyId);
    expect(pending).toMatchObject({
      conditionCaseStatus: 'pending',
      conditionCase: { labels: ['Hộp / Móp hộp'], productId: null },
      estimate: { estimateVnd: null, manualReview: 'no_reference_price' },
    });
    const early = await bed.post(`admin/buyback/${pending.id}/actions`, admin, {
      expectedVersion: 0,
      action: 'preliminary_offer',
      amountVnd: 500_000,
      details: 'Theo ảnh',
    });
    expect(early.body).toMatchObject({ reason: 'CONDITION_CASE_PENDING' });
    await bed.takeEvents();
    const decided = await bed.buybackStaff(
      pending,
      { action: 'approve', details: 'Đúng như ảnh', salePriceVnd: 1_000_000 },
      'condition-case',
    );
    // 20% of S stays with the shop up to 1,150,000 VND.
    expect(decided).toMatchObject({
      conditionCaseStatus: 'resolved',
      conditionCase: { salePriceVnd: 1_000_000 },
      estimate: { estimateVnd: 800_000, manualReview: null },
    });
    expect(await bed.takeEvents()).toMatchObject([
      { type: 'tradeIn.ConditionCaseDecided.v1', result: 'resolved', requestId: pending.id },
    ]);
    const createdId = decided.conditionCase!.productId!;
    expect(createdId).not.toBe(productId);
    expect(await bed.productOf(createdId)).toMatchObject({
      model_family_id: familyId,
      item_type_key: 'preowned',
      condition_node_ids: [nodeId],
      pricing_reference_member_vnd: 1_000_000,
      price_vnd: 1_111_111,
      buyback_price_vnd: 800_000,
      is_archived: true,
      stock: 0,
    });
    expect(await submitPreowned(familyId)).toMatchObject({
      conditionCaseStatus: 'resolved',
      estimate: { estimateVnd: 800_000 },
    });

    // The inspection has to confirm these conditions before the last offer.
    const inspected = await bed.inspectBuyback(decided);
    const unconfirmed = await bed.post(`admin/buyback/${inspected.id}/actions`, admin, {
      expectedVersion: inspected.version,
      action: 'final_offer',
      details: 'Sau kiểm hàng',
      inspectionEvidenceIds: [await bed.addEvidence(ADMIN_ID, 'buyback_inspection')],
    });
    expect(unconfirmed.status).toBe(400);
    expect(await bed.offerFinal(inspected, { conditionMatchesApproved: true })).toMatchObject({
      finalOffer: { amountVnd: 800_000, basis: 'formula' },
    });
  });

  it('keeps the price the catalog has for it', async () => {
    const { familyId } = await bed.addModel();
    await bed.addProduct({
      familyId,
      itemType: 'preowned',
      conditionNodeIds: [nodeId],
      sellingPriceVnd: 1_500_000,
    });
    const pending = await submitPreowned(familyId, { conditionNodeIds: [], otherCondition: 'Hộp hơi móp' });
    const approve = { expectedVersion: 0, action: 'approve', details: 'Là móp hộp', conditionNodeIds: [nodeId] };
    const path = `admin/buyback/${pending.id}/condition-case`;
    expect((await bed.post(path, admin, { ...approve, salePriceVnd: 1_400_000 })).status).toBe(409);
    const decided = await bed.post(path, admin, approve);
    expect(decided.body).toMatchObject({ conditionCase: { salePriceVnd: 1_500_000, otherCondition: '' } });
  });

  it('can wait for more photos, and is refused when the conditions exclude it', async () => {
    const { familyId } = await bed.addModel();
    const pending = await submitPreowned(familyId);
    const asked = await bed.buybackStaff(
      pending,
      { action: 'request_evidence', details: 'Chụp mặt sau hộp' },
      'condition-case',
    );
    expect(asked).toMatchObject({ status: 'need_more_evidence', conditionCaseStatus: 'needs_evidence' });
    const evidenceIds = [await bed.addEvidence(asked.userId, 'buyback')];
    expect(await bed.buybackAct(asked, { action: 'add_evidence', evidenceIds })).toMatchObject({
      status: 'submitted',
      conditionCaseStatus: 'pending',
    });
    const userId = await bed.newCustomer();
    const group = { modelFamilyId: familyId, itemTypeKey: 'preowned', conditionNodeIds: [groupId] };
    const answer = await bed.post('buyback', customer(userId), await bed.buybackBody(userId, group));
    expect(answer.status).toBe(400);
    expect(answer.body).toMatchObject({ reason: 'CONDITION_INVALID' });
  });
});

it('shows the recordings of an inspection to its customer and to nobody else', async () => {
  const userId = await bed.newCustomer();
  const offered = await bed.offerFinal(
    await bed.inspectBuyback(await bed.submitBuyback(userId, { referenceProductId: model.productId })),
  );
  const file = `files/${offered.inspectionEvidence[0]!.id}`;
  expect((await bed.get(file, customer(userId))).status).toBe(302);
  expect((await bed.get(file, customer(await bed.newCustomer()))).status).toBe(404);
});

describe('a trade for a product of the shop', () => {
  let itemId = 0;
  beforeEach(async () => {
    // Members pay 2,700,000 VND.
    itemId = await bed.addProduct({ listPriceVnd: 3_000_000, stock: 1 });
  });
  const offeredTrade = async (amountVnd?: number): Promise<IBuybackView> => {
    const submitted = await bed.submitBuyback(await bed.newCustomer(), {
      referenceProductId: model.productId,
      tradeProductId: itemId,
    });
    return bed.offerFinal(await bed.inspectBuyback(submitted), amountVnd === undefined ? {} : { amountVnd });
  };

  it('of a cheaper unit: the customer pays the difference, then the product is theirs', async () => {
    const offered = await offeredTrade();
    expect(offered.tradeQuote).toMatchObject({
      itemPriceVnd: 2_700_000,
      buybackVnd: 2_075_000,
      differenceVnd: 625_000,
      status: 'ready',
    });
    const accepted = await bed.buybackAct(offered, { action: 'accept' });
    expect(accepted.differenceTransfer).toMatchObject({ amountVnd: 625_000, memo: `TM${accepted.id}` });
    await bed.takeEvents();
    const settled = await bed.buybackStaff(accepted, bed.transfer(625_000), 'payout');
    // The customer pays the difference: nothing left the shop.
    expect(await bed.takeEvents()).toEqual([]);
    expect(settled).toMatchObject({
      status: 'completed',
      payout: { amountVnd: 625_000, direction: 'customer_pays' },
      tradeQuote: { status: 'settled' },
      tradeProduct: { stock: 0 },
      differenceTransfer: null,
    });
    expect(await bed.stockMovementsOf('buyback_trade', settled.id)).toEqual([{ productId: itemId, change: -1 }]);
    expect(await bed.productOf(itemId)).toMatchObject({ sold: 1 });
  });

  it('of a dearer unit: an admin approves what the shop pays back first', async () => {
    const offered = await offeredTrade(3_000_000);
    expect(offered.tradeQuote).toMatchObject({ differenceVnd: -300_000 });
    const early = await bed.post(`buyback/${offered.id}/actions`, customer(offered.userId), {
      expectedVersion: offered.version,
      action: 'accept',
    });
    expect(early.status).toBe(409);
    expect(early.body).toMatchObject({ reason: 'TRADE_REFUND_APPROVAL' });
    const approved = await bed.buybackStaff(offered, { action: 'approve_trade_refund' });
    const accepted = await bed.buybackAct(approved, { action: 'accept' });
    await bed.takeEvents();
    expect(accepted.differenceTransfer).toBeNull();
    expect(await bed.buybackStaff(accepted, bed.transfer(300_000), 'payout')).toMatchObject({
      payout: { amountVnd: 300_000, direction: 'shop_pays' },
    });
    expect(await bed.takeEvents()).toMatchObject([{ type: 'tradeIn.BuybackPaid.v1', amountVnd: 300_000 }]);
  });

  it('without a difference moves no money, and the unit can still pass its review', async () => {
    const accepted = await bed.buybackAct(await offeredTrade(2_700_000), { action: 'accept' });
    const settled = await bed.buybackStaff(accepted, bed.transfer(0), 'payout');
    expect(settled).toMatchObject({ status: 'completed', payout: null, tradeQuote: { differenceVnd: 0 } });
    const review = { productId: model.productId, details: 'Đạt', checks: ALL_CHECKS };
    expect((await bed.buybackStaff(settled, review, 'qc')).review).toMatchObject({ result: 'passed' });
  });

  it('is refused when the product is gone, also at the last step', async () => {
    const accepted = await bed.buybackAct(await offeredTrade(), { action: 'accept' });
    await bed.run('UPDATE products.product SET stock = 0 WHERE id = :itemId', { itemId });
    const late = await bed.post(`admin/buyback/${accepted.id}/payout`, admin, {
      expectedVersion: accepted.version,
      ...bed.transfer(625_000),
    });
    expect(late.status).toBe(409);
    expect(late.body).toMatchObject({ reason: 'TRADE_ITEM_UNAVAILABLE' });
    expect(await countOf('trade_in.buyback_payout', `buyback_request_id = ${accepted.id}`)).toBe(0);
    const userId = await bed.newCustomer();
    const body = await bed.buybackBody(userId, { tradeProductId: itemId });
    expect((await bed.post('buyback', customer(userId), body)).status).toBe(409);
  });
});

it('only an admin moves money, with or without the finance scope as today', async () => {
  const accepted = await acceptedBuyback();
  const path = `admin/buyback/${accepted.id}/payout`;
  const body = { expectedVersion: accepted.version, ...bed.transfer(2_075_000) };
  expect((await bed.post(path, staff, body)).status).toBe(403);
  expect((await bed.post(path, customer(accepted.userId), body)).status).toBe(403);
  expect((await bed.post(path, finance, body)).status).toBe(200);
});
