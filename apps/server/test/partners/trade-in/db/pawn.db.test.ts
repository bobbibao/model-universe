import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TradeInFacade } from '#modules/partners/trade-in/index.js';
import type { IPawnSummary, IPawnView } from '#modules/partners/trade-in/application/pawns/queries/pawn.view.js';
import { owedAfterDaysVnd } from '#modules/partners/trade-in/domain/pawns/pawn-interest.policy.js';
import {
  admin,
  compliance,
  COMPLIANCE_ID,
  createTradeInTestbed,
  customer,
  daysAgo,
  finance,
  owner,
  PAWN_POLICY,
  staff,
  type TradeInTestbed,
} from '../trade-in-testbed.js';

let bed: TradeInTestbed;
/** S = 2,500,000 VND, so the shop expects to lend 1,250,000. */
let productId = 0;
beforeAll(async () => {
  bed = await createTradeInTestbed();
  ({ productId } = await bed.addModel());
});
afterAll(() => bed.app.close());

const PRINCIPAL_VND = 1_400_000;
const interestAfter = (days: number) => owedAfterDaysVnd(PRINCIPAL_VND, days) - PRINCIPAL_VND;

/** Moves a running contract into the past; the payments stay where they are. */
const moveDates = (id: number, { disbursedAt, dueAt }: { readonly disbursedAt: Date; readonly dueAt: Date }) =>
  bed.run('UPDATE trade_in.pawn_contract SET disbursed_at = :disbursedAt, due_at = :dueAt WHERE id = :id', {
    id,
    disbursedAt,
    dueAt,
  });
/** A running contract, this many days after the money was paid out for 30 days. */
const runningPawn = async (days: number): Promise<IPawnView> => {
  const { id } = await bed.activePawn(await bed.newCustomer(), productId);
  await moveDates(id, { disbursedAt: daysAgo(days), dueAt: daysAgo(days - 30) });
  return bed.pawnOf(id);
};
const followDueDates = () => bed.app.get(TradeInFacade).followDueDates();
const overduePawn = async (unitId = productId): Promise<IPawnView> => {
  const { id } = await bed.activePawn(await bed.newCustomer(), unitId);
  await moveDates(id, { disbursedAt: daysAgo(35), dueAt: daysAgo(5) });
  await followDueDates();
  return bed.pawnOf(id);
};

it('no terms are offered before the owner approved the policy', async () => {
  const submitted = await bed.submitPawn(await bed.newCustomer(), { referenceProductId: productId });
  const quote = {
    expectedVersion: 0,
    action: 'quote',
    appraisalVnd: 2_000_000,
    principalVnd: PRINCIPAL_VND,
    termDays: 30,
    details: 'Nội dung hợp đồng mẫu',
    disposalAfterGrace: true,
  };
  const path = `admin/pawn/${submitted.id}/actions`;
  const answer = await bed.post(path, admin, quote);
  expect(answer.status).toBe(409);
  expect(answer.body).toMatchObject({ reason: 'POLICY_APPROVAL_REQUIRED' });
  await bed.approvePolicy('pawn', PAWN_POLICY);
  // The shop lends 50% to 80% of its appraisal.
  expect((await bed.post(path, admin, { ...quote, principalVnd: 1_600_001 })).status).toBe(400);
  expect((await bed.post(path, admin, quote)).status).toBe(200);
});

describe('a contract', () => {
  it('is somebody’s own: a 404 for others before anything else, a 403 for staff and a 401 for guests', async () => {
    const userId = await bed.newCustomer();
    const { id } = await bed.submitPawn(userId, { referenceProductId: productId });
    const other = customer(await bed.newCustomer());
    const step = { expectedVersion: 99, action: 'cancel', details: 'Thử' };
    expect((await bed.get(`pawn/${id}`, other)).status).toBe(404);
    expect((await bed.post(`pawn/${id}/actions`, other, step)).status).toBe(404);
    expect((await bed.post(`pawn/${id}/actions`, customer(userId), step)).status).toBe(409);
    expect((await bed.get(`admin/pawn/${id}`, staff)).status).toBe(403);
    expect((await bed.get('pawn', {})).status).toBe(401);
    const own = (await bed.get('pawn', customer(userId))).body as IPawnSummary[];
    expect(own.map((contract) => contract.id)).toEqual([id]);
  });

  it('of a used unit like a product without a model starts from S of a used one', async () => {
    const estimateLike = async (referenceProductId: number) => {
      const unit = { referenceProductId, referenceCondition: 'preowned' };
      return (await bed.submitPawn(await bed.newCustomer(), unit)).webQuote;
    };
    expect(await estimateLike(await bed.addProduct({ preownedPriceVnd: 1_000_000 }))).toMatchObject({
      referencePriceVnd: 1_000_000,
      amountVnd: 500_000,
      manualReview: null,
    });
    expect(await estimateLike(await bed.addProduct())).toMatchObject({
      amountVnd: null,
      manualReview: 'no_reference_price',
    });
  });

  it('is stored once for one key, with half of S as the first estimate', async () => {
    await bed.takeEvents();
    const userId = await bed.newCustomer();
    const body = await bed.pawnBody(userId, { referenceProductId: productId });
    const key = `pawn-key-${userId}`;
    const first = await bed.post('pawn', customer(userId), body, key);
    expect(first.body).toMatchObject({
      status: 'submitted',
      webQuote: { amountVnd: 1_250_000, manualReview: null },
      balance: { remainingVnd: 0 },
      disposal: null,
    });
    await bed.run('TRUNCATE platform.idempotency_key');
    const again = await bed.post('pawn', customer(userId), body, key);
    expect(again.body).toMatchObject({ id: (first.body as IPawnView).id });
    expect(await bed.takeEvents()).toMatchObject([{ type: 'tradeIn.Requested.v1', service: 'pawn' }]);
  });

  it('is signed, checked and in custody before the exact principal is paid out, once', async () => {
    const pawn = await bed.pawnInCustody(await bed.newCustomer(), productId);
    expect(pawn).toMatchObject({
      status: 'in_custody',
      terms: { principalVnd: PRINCIPAL_VND, policyVersion: 1, policy: PAWN_POLICY },
      simulation: { days: 30, interestVnd: interestAfter(30), owedVnd: PRINCIPAL_VND + interestAfter(30) },
    });
    const path = `admin/pawn/${pawn.id}/disbursement`;
    const pay = (actor: Record<string, string>, transfer: object) =>
      bed.post(path, actor, { expectedVersion: pawn.version, ...transfer });
    expect((await pay(admin, bed.transfer(PRINCIPAL_VND))).status).toBe(403);
    expect((await pay(finance, bed.transfer(PRINCIPAL_VND - 1))).status).toBe(409);
    await bed.takeEvents();
    const transfer = bed.transfer(PRINCIPAL_VND);
    const answers = await Promise.all([pay(finance, transfer), pay(finance, transfer)]);
    expect(answers.map(({ status }) => status)).toEqual([200, 200]);
    expect(await bed.takeEvents()).toMatchObject([{ type: 'tradeIn.PawnChanged.v1', requestId: pawn.id }]);
    const active = await bed.pawnOf(pawn.id);
    expect(active).toMatchObject({ status: 'active', payments: [{ kind: 'disbursement', amountVnd: PRINCIPAL_VND }] });
    expect(+new Date(active.dueAt!) - +new Date(active.disbursedAt!)).toBe(30 * 24 * 60 * 60 * 1000);
    expect((await pay(finance, bed.transfer(PRINCIPAL_VND))).status).toBe(409);
  });

  it('keeps the order of its steps', async () => {
    const userId = await bed.newCustomer();
    const submitted = await bed.submitPawn(userId, { referenceProductId: productId });
    const quoted = await bed.pawnStaff(submitted, {
      action: 'quote',
      appraisalVnd: 2_000_000,
      principalVnd: PRINCIPAL_VND,
      termDays: 30,
      details: 'Nội dung hợp đồng mẫu',
      disposalAfterGrace: true,
    });
    const own = (version: number, body: object) =>
      bed.post(`pawn/${quoted.id}/actions`, customer(userId), { expectedVersion: version, ...body });
    // The customer has to see that the shop may sell the unit after the grace period.
    const blind = { action: 'accept', termsAccepted: true, disposalTermsAccepted: false };
    expect((await own(quoted.version, blind)).status).toBe(409);
    const accepted = await bed.pawnAct(quoted, { ...blind, disposalTermsAccepted: true });
    const photo = accepted.evidence[0]!.id;
    expect((await own(accepted.version, { action: 'attach_contract', evidenceIds: [photo] })).status).toBe(400);
    const receive = {
      expectedVersion: accepted.version,
      action: 'receive_asset',
      custodyReference: 'KHO-SOM',
      details: 'Chưa ký',
      handoverVerified: true,
      conditionMatchesAgreement: true,
    };
    expect((await bed.post(`admin/pawn/${accepted.id}/actions`, admin, receive)).status).toBe(409);
    expect(await bed.pawnAct(accepted, { action: 'cancel', details: 'Đổi ý' })).toMatchObject({ status: 'cancelled' });
  });

  it('of an unknown condition waits for an admin, who may ask for more photos', async () => {
    const groupId = await bed.addCondition('Khớp', null, false);
    const nodeId = await bed.addCondition('Lỏng khớp', groupId);
    const { familyId } = await bed.addModel();
    const submitted = await bed.submitPawn(await bed.newCustomer(), {
      modelFamilyId: familyId,
      itemTypeKey: 'preowned',
      conditionNodeIds: [nodeId],
    });
    expect(submitted).toMatchObject({ conditionCaseStatus: 'pending', webQuote: { amountVnd: null } });
    const asked = await bed.pawnStaff(
      submitted,
      { action: 'request_evidence', details: 'Quay khớp gối' },
      admin,
      'condition-case',
    );
    const evidenceIds = [await bed.addEvidence(asked.userId, 'pawn')];
    const answered = await bed.pawnAct(asked, { evidenceIds }, 'condition-evidence');
    expect(answered).toMatchObject({ conditionCaseStatus: 'pending' });
    const decided = await bed.pawnStaff(
      answered,
      { action: 'approve', details: 'Lỏng khớp gối', salePriceVnd: 1_000_001 },
      admin,
      'condition-case',
    );
    expect(decided).toMatchObject({ conditionCaseStatus: 'resolved', webQuote: { amountVnd: 500_001 } });
  });
});

describe('a repayment', () => {
  it('pays the interest first, and the last one gives the unit back', async () => {
    const pawn = await runningPawn(10);
    const { interestVnd, remainingVnd } = pawn.balance;
    // The clock runs by the second: 1 VND more every 20 seconds.
    expect(interestVnd - interestAfter(10)).toBeGreaterThanOrEqual(0);
    expect(interestVnd - interestAfter(10)).toBeLessThan(10);
    expect(remainingVnd).toBe(PRINCIPAL_VND + interestVnd);
    const partly = await bed.payPawn(pawn, 'redemption', 500_000);
    const [, first] = partly.payments;
    expect(first!.interestVnd + first!.principalVnd).toBe(500_000);
    expect(first!.interestVnd - interestVnd).toBeLessThan(10);
    expect(partly).toMatchObject({ status: 'active' });

    const path = `admin/pawn/${pawn.id}/redemption`;
    const tooMuch = { expectedVersion: partly.version, ...bed.transfer(partly.balance.remainingVnd + 1000) };
    expect((await bed.post(path, finance, tooMuch)).status).toBe(409);
    let last = partly;
    // A second may add 1 VND between reading what is owed and paying it.
    while (last.status !== 'repaid') last = await bed.payPawn(last, 'redemption', last.balance.remainingVnd);
    expect(last).toMatchObject({ balance: { remainingVnd: 0 }, redeemTransfer: null });
    const principal = last.payments.filter(({ kind }) => kind === 'redemption');
    expect(principal.reduce((sum, payment) => sum + payment.principalVnd, 0)).toBe(PRINCIPAL_VND);
    const returned = await bed.pawnStaff(last, {
      action: 'handback',
      details: 'Khách nhận đủ',
      handoverVerified: true,
    });
    expect(returned).toMatchObject({ status: 'returned' });
  });

  it('with the reference of another contract is refused', async () => {
    const [one, other] = [await runningPawn(3), await runningPawn(3)];
    const transfer = bed.transfer(100_000);
    await bed.payPawn(one, 'redemption', 100_000, transfer.externalReference);
    const answer = await bed.post(`admin/pawn/${other.id}/redemption`, finance, {
      expectedVersion: other.version,
      ...transfer,
    });
    expect(answer.status).toBe(409);
    expect(answer.body).toMatchObject({ reason: 'PAYMENT_REFERENCE_REUSED' });
  });
});

describe('an extension', () => {
  /** 1,400,000 VND for 30 days; every more day costs interest on the interest. */
  const addedInterest = interestAfter(40) - interestAfter(30);
  const ask = async (pawn: IPawnView, days: number) =>
    bed.post(`pawn/${pawn.id}/actions`, customer(pawn.userId), {
      expectedVersion: pawn.version,
      action: 'request_extension',
      proposedDueAt: new Date(+new Date(pawn.dueAt!) + days * 24 * 60 * 60 * 1000).toISOString(),
      details: 'Cần thêm thời gian',
    });

  it('needs the interest of the added days first', async () => {
    const pawn = await runningPawn(20);
    const asked = (await ask(pawn, 10)).body as IPawnView;
    expect(asked.extensionRequest).toMatchObject({
      creditDueVnd: addedInterest,
      ceilingVnd: 1_600_000,
      eligible: true,
      creditReceivedVnd: 0,
    });
    const decision = { action: 'extension_decision', accepted: true, details: 'Đã nhận lãi' };
    const path = `admin/pawn/${pawn.id}/actions`;
    expect((await bed.post(path, admin, { expectedVersion: asked.version, ...decision })).status).toBe(403);
    expect((await bed.post(path, finance, { expectedVersion: asked.version, ...decision })).status).toBe(409);
    const tooMuch = { expectedVersion: asked.version, ...bed.transfer(addedInterest + 1) };
    expect((await bed.post(`admin/pawn/${pawn.id}/extension-credit`, finance, tooMuch)).status).toBe(409);
    const prepaid = await bed.payPawn(asked, 'extension-credit', addedInterest);
    expect(prepaid.extensionRequest).toMatchObject({ creditReceivedVnd: addedInterest });
    const extended = await bed.pawnStaff(prepaid, decision, finance);
    expect(extended).toMatchObject({ status: 'active', extensionRequest: null });
    expect(+new Date(extended.dueAt!) - +new Date(pawn.dueAt!)).toBe(10 * 24 * 60 * 60 * 1000);
  });

  it('is refused when the debt would pass 80% of the appraisal', async () => {
    const answer = await ask(await runningPawn(20), 20);
    expect(answer.status).toBe(409);
  });

  it('gives the interest nobody used back, to the customer only and once', async () => {
    const pawn = await runningPawn(10);
    const asked = (await ask(pawn, 10)).body as IPawnView;
    const prepaid = await bed.payPawn(asked, 'extension-credit', addedInterest);
    const path = `pawn/${pawn.id}/credit-refund-request`;
    const wanted = (amountVnd: number) => ({
      amountVnd,
      reason: 'Trả sớm',
      account: { bank: '970422', number: '0123456789', holder: 'NGUYEN VAN KHACH' },
    });
    expect((await bed.post(path, customer(pawn.userId), wanted(1000))).status).toBe(409);
    // The prepayment covers the interest until today, so only the principal is left to pay.
    expect(prepaid.balance).toMatchObject({ remainingVnd: PRINCIPAL_VND });
    const repaid = await bed.payPawn(prepaid, 'redemption', PRINCIPAL_VND);
    const [last] = repaid.payments.slice(-1);
    const unusedVnd = addedInterest - last!.creditAppliedVnd;
    expect(repaid).toMatchObject({ status: 'repaid', balance: { surplusCreditVnd: unusedVnd } });

    expect((await bed.post(path, customer(await bed.newCustomer()), wanted(unusedVnd))).status).toBe(404);
    expect((await bed.post(path, customer(pawn.userId), wanted(unusedVnd + 1))).status).toBe(409);
    const requested = await bed.post(path, customer(pawn.userId), wanted(unusedVnd));
    expect(requested.status).toBe(200);
    expect((await bed.post(path, customer(pawn.userId), wanted(unusedVnd))).status).toBe(409);
    const { id: refundId } = requested.body as { id: number };
    await bed.payRefund(refundId, unusedVnd);
    const after = await bed.pawnOf(pawn.id);
    expect(after.refunds).toMatchObject([{ id: refundId, status: 'completed', amountVnd: unusedVnd }]);
    expect(after.payments.at(-1)).toMatchObject({ kind: 'credit_refund', amountVnd: unusedVnd });
    expect(after.balance).toMatchObject({ surplusCreditVnd: 0, remainingVnd: 0 });
  });
});

it('reminds the customer once for each step towards the due date, and never disposes of anything itself', async () => {
  const eventsOf = async (id: number) =>
    (await bed.takeEvents()).filter((event) => 'requestId' in event && event.requestId === id);
  const { id } = await runningPawn(26);
  await bed.takeEvents();
  await followDueDates();
  expect(await eventsOf(id)).toMatchObject([{ stage: 'ten_days_left' }, { stage: 'five_days_left' }]);
  await followDueDates();
  expect(await eventsOf(id)).toEqual([]);

  await moveDates(id, { disbursedAt: daysAgo(31), dueAt: daysAgo(1) });
  await followDueDates();
  expect(await eventsOf(id)).toMatchObject([{ type: 'tradeIn.PawnDue.v1', stage: 'grace' }]);
  expect(await bed.pawnOf(id)).toMatchObject({ status: 'DUE_GRACE', isOverdue: true });
  await moveDates(id, { disbursedAt: daysAgo(33), dueAt: daysAgo(3) });
  await Promise.all([followDueDates(), followDueDates()]);
  expect(await eventsOf(id)).toMatchObject([{ stage: 'overdue_review' }]);
  expect(await bed.pawnOf(id)).toMatchObject({ status: 'OVERDUE_REVIEW' });
});

describe('an overdue unit', () => {
  const notice = async (served: Date, eligible: Date) => ({
    action: 'record_notice',
    details: 'Thư bảo đảm số 1',
    evidenceIds: [await bed.addEvidence(COMPLIANCE_ID, 'pawn')],
    servedAt: served.toISOString(),
    eligibleAt: eligible.toISOString(),
    noticeValidityVerified: true,
  });
  const complianceApproval = { action: 'compliance_disposal', details: 'Đúng quy trình' };
  const financeApproval = { action: 'finance_disposal', details: 'Đã đối chiếu dư nợ' };
  const disposal = {
    action: 'dispose',
    details: 'Quá hạn, đã báo',
    disposalReference: 'QD-XL-01',
    authorized: true,
    contractEligibilityVerified: true,
  };

  it('is disposed of after the notice and by two people, then sold like any unit of the shop', async () => {
    const unit = await bed.addModel({ isArchived: true });
    const overdue = await overduePawn(unit.productId);
    const path = `admin/pawn/${overdue.id}/actions`;
    const attempt = (actor: Record<string, string>, pawn: IPawnView, body: object) =>
      bed.post(path, actor, { expectedVersion: pawn.version, ...body });
    expect((await attempt(compliance, overdue, complianceApproval)).status).toBe(409);
    expect((await attempt(admin, overdue, complianceApproval)).status).toBe(403);
    const waiting = await bed.pawnStaff(overdue, await notice(daysAgo(1), daysAgo(-1)), compliance);
    expect((await attempt(compliance, waiting, complianceApproval)).status).toBe(409);
    const noticed = await bed.pawnStaff(waiting, await notice(daysAgo(2), daysAgo(1)), compliance);
    expect((await attempt(finance, noticed, financeApproval)).status).toBe(403);
    const checked = await bed.pawnStaff(noticed, complianceApproval, owner);
    const alone = await attempt(owner, checked, financeApproval);
    expect([alone.status, alone.body]).toEqual([
      403,
      expect.objectContaining({ reason: 'PAWN_TWO_APPROVERS_REQUIRED' }),
    ]);
    expect((await attempt(admin, checked, disposal)).status).toBe(409);
    const approved = await bed.pawnStaff(checked, financeApproval, finance);
    const disposed = await bed.pawnStaff(approved, disposal);
    expect(disposed).toMatchObject({ status: 'disposed', disposal: { sales: [], entries: [] } });

    const intake = { productId: unit.productId, details: 'Nhập kho', actualPhotosVerified: true };
    const early = await bed.post(`admin/pawn/${overdue.id}/intake`, admin, {
      expectedVersion: disposed.version,
      ...intake,
    });
    expect(early.status).toBe(409);
    const owned = await bed.pawnStaff(
      disposed,
      {
        action: 'title_transfer',
        details: 'GIAY-CHUYEN-QUYEN',
        evidenceIds: [await bed.addEvidence(COMPLIANCE_ID, 'pawn')],
        ownershipTransferVerified: true,
      },
      compliance,
    );
    const stocked = await bed.pawnStaff(owned, intake, admin, 'intake');
    // The unit costs what the shop paid out for it.
    expect(await bed.productOf(unit.productId)).toMatchObject({
      stock: 1,
      import_price_vnd: PRINCIPAL_VND,
      ownership_reference: 'GIAY-CHUYEN-QUYEN',
    });
    const published = await bed.pawnStaff(stocked, { actualPhotosVerified: true }, admin, 'publish');
    expect(await bed.productOf(unit.productId)).toMatchObject({ is_archived: false, listing_status: 'published' });

    // Somebody else claims the unit: nobody can buy it until compliance decided.
    const disputed = await bed.pawnAct(published, { action: 'raise_dispute', details: 'Chưa nhận được thông báo' });
    expect(disputed.governance).toMatchObject({ disputed: true, titleTransfer: null });
    expect(await bed.productOf(unit.productId)).toMatchObject({ inventory_status: 'quarantine' });
  });

  it('a payment makes the approvals void', async () => {
    const overdue = await overduePawn();
    const noticed = await bed.pawnStaff(overdue, await notice(daysAgo(2), daysAgo(1)), compliance);
    const checked = await bed.pawnStaff(noticed, complianceApproval, compliance);
    const approved = await bed.pawnStaff(checked, financeApproval, finance);
    const paid = await bed.payPawn(approved, 'redemption', 100_000);
    expect(paid.governance).toMatchObject({ complianceApproval: null, financeApproval: null });
    const answer = await bed.post(`admin/pawn/${paid.id}/actions`, admin, {
      expectedVersion: paid.version,
      ...disposal,
    });
    expect(answer.status).toBe(409);
  });

  it('a dispute stops the money until compliance resolved it', async () => {
    const disputed = await bed.pawnStaff(await runningPawn(5), { action: 'mark_dispute', details: 'Tranh chấp' });
    const path = `admin/pawn/${disputed.id}/redemption`;
    const pay = { expectedVersion: disputed.version, ...bed.transfer(100_000) };
    expect((await bed.post(path, finance, pay)).status).toBe(409);
    const proof = { evidenceIds: [await bed.addEvidence(COMPLIANCE_ID, 'pawn')] };
    const resolved = await bed.pawnStaff(
      disputed,
      { action: 'resolve_dispute', details: 'Biên bản hoà giải', ...proof },
      compliance,
    );
    expect((await bed.payPawn(resolved, 'redemption', 100_000)).payments).toHaveLength(2);
  });
});
