import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { IPawnView } from '#modules/partners/trade-in/application/pawns/queries/pawn.view.js';
import {
  admin,
  createTradeInTestbed,
  customer,
  daysAgo,
  finance,
  FINANCE_ID,
  type ISaleInput,
  type TradeInTestbed,
} from '../trade-in-testbed.js';

let bed: TradeInTestbed;
beforeAll(async () => {
  bed = await createTradeInTestbed();
});
afterAll(() => bed.app.close());

const ACCOUNT = { bankName: 'Ngân hàng Mẫu', accountNumber: '0012345678', holderName: 'NGUYEN VAN MAU' };

/** 1,400,000 VND paid out 35 days ago at 0.03% a day: 14,700 VND of interest. The unit was sold after the disposal. */
const soldUnit = async (input: ISaleInput = {}) => {
  const { productId } = await bed.addModel();
  const id = await bed.addContract(await bed.newCustomer(), { productId });
  const sale = await bed.addSale(productId, input);
  return { ...sale, pawn: await bed.pawnOf(id) };
};
const offerBody = (orderItemId: number, costs: object[] = []) => ({
  orderItemId,
  costs,
  agreementText: 'Bản đối trừ số 1',
});
const offer = (pawn: IPawnView, orderItemId: number, costs: object[] = []) =>
  bed.pawnStaff(pawn, offerBody(orderItemId, costs), finance, 'disposal/offer');
const sign = async (pawn: IPawnView, changed: object = {}): Promise<IPawnView> =>
  bed.pawnAct(
    pawn,
    {
      decision: 'accept',
      termsAccepted: true,
      costsAccepted: true,
      accrualAcknowledged: true,
      evidenceIds: [await bed.addEvidence(pawn.userId, 'pawn_settlement')],
      payoutAccount: ACCOUNT,
      ...changed,
    },
    'disposal/decision',
  );
const EXECUTE = { amendmentReference: 'PL-01', bilateralSignatureVerified: true };
const execute = (pawn: IPawnView) => bed.pawnStaff(pawn, EXECUTE, finance, 'disposal/execute');
const refuse = (pawn: IPawnView, route: string, body: object, actor = finance) =>
  bed.post(`admin/pawn/${pawn.id}/disposal/${route}`, actor, { expectedVersion: pawn.version, ...body });
const cost = async (amountVnd: number, sha256?: string) => ({
  description: 'Phí vận chuyển',
  amountVnd,
  evidenceId: await bed.addEvidence(FINANCE_ID, 'pawn_settlement', sha256 === undefined ? {} : { sha256 }),
});

it('a surplus goes to the customer, to the account they signed for and after a second person agreed', async () => {
  const { pawn, orderItemId } = await soldUnit();
  expect(pawn.disposal).toMatchObject({ sales: [{ orderItemId, netProceedsVnd: 1_800_000, recorded: false }] });
  const expense = await cost(50_000);
  const offered = await offer(pawn, orderItemId, [expense]);
  // The customer reads the paper finance uploaded for their contract; nobody else does.
  const paper = `files/${expense.evidenceId}`;
  expect((await bed.get(paper, customer(pawn.userId))).status).toBe(302);
  expect((await bed.get(paper, customer(await bed.newCustomer()))).status).toBe(404);
  expect(offered.disposalStatement).toMatchObject({
    status: 'offered',
    netProceedsVnd: 1_800_000,
    interestVnd: 14_700,
    principalAppliedVnd: 1_400_000,
    interestAppliedVnd: 14_700,
    remainingVnd: 0,
    surplusVnd: 335_300,
  });
  expect((await refuse(offered, 'execute', EXECUTE)).status).toBe(409);
  const unsigned = await bed.post(`pawn/${pawn.id}/disposal/decision`, customer(pawn.userId), {
    expectedVersion: offered.version,
    decision: 'accept',
    termsAccepted: true,
    costsAccepted: true,
    evidenceIds: [await bed.addEvidence(pawn.userId, 'pawn_settlement')],
  });
  expect(unsigned.status).toBe(400);
  const applied = await execute(await sign(offered));
  expect(applied).toMatchObject({
    disposalStatement: null,
    disposal: {
      proceedsVnd: 1_800_000,
      costsVnd: 50_000,
      remainingVnd: 0,
      surplusVnd: 335_300,
      reconciliationRequired: false,
      entries: [{ kind: 'sale', amountVnd: 1_800_000, costsVnd: 50_000 }],
    },
  });
  expect(applied.disposalSettledAt).not.toBeNull();

  const account = { bank: ACCOUNT.bankName, number: ACCOUNT.accountNumber, holder: ACCOUNT.holderName };
  const surplus = { kind: 'surplus', amountVnd: 335_300, reason: 'Phần dư sau thanh lý', account };
  expect((await refuse(applied, 'payment', surplus, admin)).status).toBe(403);
  const other = { ...surplus, account: { ...account, number: '9999999999' } };
  expect((await refuse(applied, 'payment', other)).status).toBe(409);
  expect((await refuse(applied, 'payment', { ...surplus, amountVnd: 335_301 })).status).toBe(409);
  expect((await refuse(applied, 'payment', surplus)).status).toBe(200);
  const [refund] = await bed.select<{ id: number }>(
    `SELECT id FROM refunds.money_operation WHERE purpose = 'pawn_disposal_surplus' AND entity_id = :id`,
    { id: pawn.id },
  );
  expect((await bed.payRefundByHand(refund!.id, finance)).status).toBe(403);
  expect((await bed.payRefundByHand(refund!.id)).status).toBe(200);
  const paid = await bed.pawnOf(pawn.id);
  expect(paid.disposal).toMatchObject({ surplusPaidVnd: 335_300, surplusVnd: 0 });
  expect(paid.events.at(-1)).toMatchObject({ details: { amountVnd: 335_300, verifiedBy: 'owner' } });
});

it('what the sale did not cover is repaid in parts, and never more than is owed', async () => {
  const { pawn, orderItemId } = await soldUnit({ priceVnd: 1_000_000 });
  const applied = await execute(await sign(await offer(pawn, orderItemId)));
  expect(applied.disposal).toMatchObject({ remainingVnd: 414_700, principalAppliedVnd: 1_000_000, surplusVnd: 0 });
  const repay = (amountVnd: number) => ({ kind: 'repayment', ...bed.transfer(amountVnd) });
  const first = repay(200_000);
  const partly = (await refuse(applied, 'payment', first)).body as IPawnView;
  expect(partly.disposal).toMatchObject({ repaymentsVnd: 200_000, remainingVnd: 214_700 });
  expect(partly.disposalSettledAt).toBeNull();
  // The same transfer again changes nothing.
  expect((await refuse(applied, 'payment', first)).body).toMatchObject({ version: partly.version });
  expect((await refuse(partly, 'payment', repay(214_701))).status).toBe(409);
  const settled = (await refuse(partly, 'payment', repay(214_700))).body as IPawnView;
  expect(settled.disposal).toMatchObject({ remainingVnd: 0, interestAppliedVnd: 14_700 });
  expect(settled.disposalSettledAt).not.toBeNull();
});

it('a refund to the buyer needs a new signed statement, which lowers the proceeds once', async () => {
  const { pawn, orderId, orderItemId } = await soldUnit();
  const applied = await execute(await sign(await offer(pawn, orderItemId)));
  await bed.addOrderRefund(orderId, orderItemId, 700_000);
  const changed = await bed.pawnOf(pawn.id);
  expect(changed.disposal).toMatchObject({ reconciliationRequired: true });
  const surplus = {
    kind: 'surplus',
    amountVnd: 385_300,
    reason: 'Phần dư sau thanh lý',
    account: { bank: ACCOUNT.bankName, number: ACCOUNT.accountNumber, holder: ACCOUNT.holderName },
  };
  const early = await refuse(applied, 'payment', surplus);
  expect(early.status).toBe(409);
  expect(early.body).toMatchObject({ reason: 'PAWN_SALE_RECONCILIATION_REQUIRED' });

  expect((await refuse(changed, 'offer', offerBody(orderItemId, [await cost(10_000)]))).status).toBe(400);
  const corrected = await offer(changed, orderItemId);
  expect(corrected.disposalStatement).toMatchObject({
    netProceedsVnd: 1_100_000,
    previousProceedsVnd: 1_800_000,
    remainingVnd: 314_700,
  });
  const revised = await execute(await sign(corrected));
  expect(revised.disposal).toMatchObject({
    proceedsVnd: 1_100_000,
    remainingVnd: 314_700,
    surplusVnd: 0,
    reconciliationRequired: false,
    entries: [{ kind: 'sale' }, { kind: 'sale_revision', amountVnd: -700_000 }],
  });
});

describe('a statement', () => {
  it('about a sale that was paid in advance names that payment', async () => {
    const { pawn, orderItemId } = await soldUnit({ paidBy: 'prepayment' });
    const { disposalStatement } = await offer(pawn, orderItemId);
    expect(disposalStatement).toMatchObject({ receiptId: null, netProceedsVnd: 1_800_000 });
    expect(disposalStatement!.prepaymentId).toBeGreaterThan(0);
  });

  it('shares the discount of an order with other goods by their value', async () => {
    const { pawn, orderId, orderItemId } = await soldUnit({ otherLineVnd: 200_000, discountVnd: 200_000 });
    const offered = await offer(pawn, orderItemId);
    expect(offered.disposalStatement).toMatchObject({ netProceedsVnd: 1_620_000 });
    await bed.addOrderRefund(orderId, orderItemId, 100_000);
    const signed = await sign(offered);
    const stale = await refuse(signed, 'execute', EXECUTE);
    expect(stale.status).toBe(409);
    expect(stale.body).toMatchObject({ reason: 'PAWN_STATEMENT_STALE' });
    // A refund that does not say which goods it was for cannot be shared out.
    await bed.addOrderRefund(orderId, null, 50_000);
    const withdrawn = await bed.pawnAct(signed, { decision: 'withdraw', details: 'Số cũ' }, 'disposal/decision');
    const unknown = await refuse(withdrawn, 'offer', offerBody(orderItemId));
    expect(unknown.body).toMatchObject({ reason: 'PAWN_REFUND_ALLOCATION_REQUIRED' });
  });

  it('is void once the interest changed', async () => {
    const { pawn, orderItemId } = await soldUnit();
    const signed = await sign(await offer(pawn, orderItemId));
    await bed.run('UPDATE trade_in.pawn_contract SET disbursed_at = :disbursedAt WHERE id = :id', {
      id: pawn.id,
      disbursedAt: daysAgo(36),
    });
    const stale = await refuse(signed, 'execute', EXECUTE);
    expect(stale.status).toBe(409);
    expect(stale.body).toMatchObject({ reason: 'PAWN_STATEMENT_STALE' });
  });

  it('needs new signatures and a paper of its own for every cost', async () => {
    const { pawn, orderItemId } = await soldUnit();
    const same = [await cost(10_000, 'one-paper'), await cost(20_000, 'one-paper')];
    expect((await refuse(pawn, 'offer', offerBody(orderItemId, same))).status).toBe(400);
    expect((await refuse(pawn, 'offer', offerBody(orderItemId, [await cost(1_800_001)]))).status).toBe(400);

    const scan = (sha256: string) => bed.addEvidence(pawn.userId, 'pawn_settlement', { sha256 });
    const signed = await sign(await offer(pawn, orderItemId), { evidenceIds: [await scan('scan-1')] });
    const withdrawn = await bed.pawnAct(signed, { decision: 'withdraw', details: 'Sai phí' }, 'disposal/decision');
    const again = await offer(withdrawn, orderItemId);
    const reused = await bed.post(`pawn/${pawn.id}/disposal/decision`, customer(pawn.userId), {
      expectedVersion: again.version,
      decision: 'accept',
      termsAccepted: true,
      costsAccepted: true,
      evidenceIds: [await scan('scan-1')],
      payoutAccount: ACCOUNT,
    });
    expect(reused.status).toBe(400);
    expect(await sign(again, { evidenceIds: [await scan('scan-2')] })).toMatchObject({
      disposalStatement: { status: 'accepted', payoutAccount: ACCOUNT },
    });
  });

  it('is signed by the customer only', async () => {
    const { pawn, orderItemId } = await soldUnit();
    const offered = await offer(pawn, orderItemId);
    const other = await bed.newCustomer();
    const answer = await bed.post(`pawn/${pawn.id}/disposal/decision`, customer(other), {
      expectedVersion: offered.version,
      decision: 'withdraw',
      details: 'Không phải của tôi',
    });
    expect(answer.status).toBe(404);
  });
});

describe('a sale cannot be used', () => {
  const offerAnswer = async (input: ISaleInput) => {
    const { pawn, orderItemId } = await soldUnit(input);
    return refuse(pawn, 'offer', offerBody(orderItemId));
  };

  it('before the buyer paid', async () => {
    expect((await offerAnswer({ paidBy: null })).body).toMatchObject({ reason: 'PAWN_SALE_UNCOLLECTED' });
  });

  it('while the buyer wants to return the unit', async () => {
    const { pawn, orderId, orderItemId } = await soldUnit();
    await bed.run(
      `INSERT INTO returns.return_request (order_id, user_id, status, created_at, updated_at)
       VALUES (:orderId, :userId, 'REQUESTED', now(), now())`,
      { orderId, userId: pawn.userId },
    );
    const answer = await refuse(pawn, 'offer', offerBody(orderItemId));
    expect(answer.status).toBe(409);
    expect(answer.body).toMatchObject({ reason: 'PAWN_SALE_DISPUTED' });
  });

  it('when it was of another unit, or the title is not the shop’s', async () => {
    const [one, other] = [await soldUnit(), await soldUnit()];
    expect((await refuse(one.pawn, 'offer', offerBody(other.orderItemId))).status).toBe(404);
    const { productId } = await bed.addModel();
    const governance = { identityVerified: true, ownershipVerified: true };
    const id = await bed.addContract(await bed.newCustomer(), { productId, governance });
    const { orderItemId } = await bed.addSale(productId);
    const answer = await refuse(await bed.pawnOf(id), 'offer', offerBody(orderItemId));
    expect(answer.body).toMatchObject({ reason: 'PAWN_DISPOSAL_REQUIRED' });
  });
});
