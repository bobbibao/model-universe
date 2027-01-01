import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { IListingGuaranteesView } from '#modules/partners/marketplace/application/guarantees/queries/guarantee.view.js';
import type { IListingView } from '#modules/partners/marketplace/application/listings/queries/listing.view.js';
import {
  admin,
  ADMIN_ID,
  application,
  content,
  createMarketplaceTestbed,
  customer,
  type MarketplaceTestbed,
  staff,
} from '../marketplace-testbed.js';

let bed: MarketplaceTestbed;
let seller: Awaited<ReturnType<MarketplaceTestbed['addSeller']>>;
beforeAll(async () => {
  Object.assign(process.env, {
    SHOP_BANK_NAME: 'Ngân hàng Shop',
    SHOP_BANK_ACCOUNT: '0000000000',
    SHOP_BANK_HOLDER: 'MODEL UNIVERSE',
  });
  bed = await createMarketplaceTestbed();
  seller = await bed.addSeller();
});
afterAll(() => bed.app.close());
beforeEach(() => bed.takeEvents());

let sequence = 0;
const newReference = () => `FT-GUARANTEE-${sequence++}`;
const act = (listingId: number, body: object, actor: Record<string, string> = seller.actor) =>
  bed.post(`partners/listings/${listingId}/guarantee`, actor, body);
const record = (listingId: number, body: object, actor = admin, key?: string) =>
  bed.post(
    `admin/partner-listings/${listingId}/guarantee`,
    actor,
    { reason: 'Sao kê ngân hàng', moneyVerified: true, ...body },
    key,
  );

const consentFor = async (listing: IListingView) => {
  const { quote } = await bed.guaranteesOf(listing.id);
  return {
    action: 'accept',
    expectedVersion: listing.version,
    policyVersion: quote!.policyVersion,
    requiredVnd: quote!.requiredVnd,
    termsAccepted: true,
  };
};
/** An approved listing of 150,001 VND whose seller accepted the guarantee. */
const addAccepted = async (userId = seller.userId) => {
  const listing = await bed.addApprovedListing(userId, { priceVnd: 150_001 });
  const accepted = await act(listing.id, await consentFor(listing), customer(userId));
  expect(accepted.status).toBe(200);
  const [guarantee] = (accepted.body as IListingGuaranteesView).guarantees;
  return { listing, guaranteeId: guarantee!.id, amountVnd: guarantee!.terms.requiredVnd };
};

it('asks for nothing before the owner approved a policy', async () => {
  const listing = await bed.addApprovedListing(seller.userId);
  expect(await bed.guaranteesOf(listing.id)).toMatchObject({ quote: null, isPolicyRequired: true, guarantees: [] });
  const consent = { action: 'accept', expectedVersion: 3, policyVersion: 1, requiredVnd: 15_000, termsAccepted: true };
  const refused = await act(listing.id, consent);
  expect(refused.status).toBe(409);
  expect(refused.body).toMatchObject({ reason: 'POLICY_APPROVAL_REQUIRED' });
});

describe('with an approved policy', () => {
  beforeAll(() => bed.approvePolicy('ceil'));

  it('takes 10% rounded up, for exactly the terms the seller read, once', async () => {
    const listing = await bed.addApprovedListing(seller.userId, { priceVnd: 150_001 });
    const consent = await consentFor(listing);
    expect(consent.requiredVnd).toBe(15_001);
    expect((await act(listing.id, { ...consent, termsAccepted: false })).status).toBe(400);
    const changed = await act(listing.id, { ...consent, requiredVnd: 15_000 });
    expect(changed.status).toBe(409);
    expect(changed.body).toMatchObject({ reason: 'PARTNER_STATE_CHANGED' });
    await bed.takeEvents();

    const answers = await Promise.all([act(listing.id, consent), act(listing.id, consent)]);
    expect(answers.map(({ status }) => status)).toEqual([200, 200]);
    const view = await bed.guaranteesOf(listing.id);
    expect(view.guarantees).toHaveLength(1);
    const [guarantee] = view.guarantees;
    expect(guarantee).toMatchObject({
      heldVnd: 0,
      isCancelled: false,
      terms: { productValueVnd: 150_001, requiredVnd: 15_001, priceVnd: 150_001, quantity: 1, sku: listing.sku },
    });
    expect(view.transfer).toEqual({
      guaranteeId: guarantee!.id,
      amountVnd: 15_001,
      memo: `KQ${guarantee!.id}`,
      account: { bankName: 'Ngân hàng Shop', accountNumber: '0000000000', accountHolder: 'MODEL UNIVERSE' },
    });
    expect(await bed.takeEvents()).toEqual([
      {
        type: 'marketplace.GuaranteeAccepted.v1',
        guaranteeId: guarantee!.id,
        listingId: listing.id,
        sellerUserId: seller.userId,
        amountVnd: 15_001,
        transferMemo: `KQ${guarantee!.id}`,
      },
    ]);
    const other = await act(listing.id, { ...consent, requiredVnd: 1 });
    expect(other.body).toMatchObject({ reason: 'PARTNER_STATE_CHANGED' });
  });

  it('records the money once, whatever is sent twice, and gives it back once', async () => {
    const { listing, guaranteeId, amountVnd } = await addAccepted();
    const receipt = { guaranteeId, kind: 'receipt', amountVnd, externalReference: newReference() };
    const wrong = await record(listing.id, { ...receipt, amountVnd: amountVnd - 1 });
    expect(wrong.status).toBe(409);
    expect(wrong.body).toMatchObject({ reason: 'PARTNER_GUARANTEE_TRANSFER' });
    await bed.takeEvents();
    const answers = await Promise.all([record(listing.id, receipt), record(listing.id, receipt)]);
    expect(answers.map(({ status }) => status)).toEqual([200, 200]);
    const facts = { guaranteeId, listingId: listing.id, sellerUserId: seller.userId, amountVnd };
    expect(await bed.takeEvents()).toEqual([
      {
        type: 'marketplace.GuaranteeTransferRecorded.v1',
        ...facts,
        kind: 'receipt',
        externalReference: receipt.externalReference,
      },
    ]);
    expect((await bed.guaranteesOf(listing.id)).guarantees[0]).toMatchObject({ heldVnd: amountVnd });
    expect((await record(listing.id, { ...receipt, externalReference: newReference() })).status).toBe(409);
    expect((await act(listing.id, { action: 'cancel', guaranteeId })).body).toMatchObject({
      reason: 'PARTNER_GUARANTEE_HELD',
    });
    const edit = { ...content, action: 'edit', photoIds: listing.photos.map(({ id }) => id) };
    expect((await bed.act(listing, seller.userId, edit)).body).toMatchObject({ reason: 'PARTNER_GUARANTEE_HELD' });

    const refund = { ...receipt, kind: 'refund', externalReference: newReference(), bankVerified: true };
    expect((await record(listing.id, refund)).status).toBe(409);
    await bed.takeEvents();
    await bed.act(listing, seller.userId, { action: 'hide' }).expect(200);
    expect(await bed.takeEvents()).toMatchObject([{ type: 'marketplace.ListingWithdrawn.v1', listingId: listing.id }]);
    expect((await record(listing.id, { ...refund, bankVerified: false })).body).toMatchObject({
      reason: 'PARTNER_GUARANTEE_BANK',
    });
    await Promise.all([record(listing.id, refund), record(listing.id, refund)]);
    const [returned] = (await bed.guaranteesOf(listing.id)).guarantees;
    expect(returned).toMatchObject({ heldVnd: 0, transfers: [{ kind: 'receipt' }, { kind: 'refund' }] });
    expect(await bed.takeEvents()).toMatchObject([{ ...facts, kind: 'refund' }]);
  });

  it('puts a listing on sale once its guarantee is here, and gives the guarantee back when nothing is owed', async () => {
    const own = await bed.addSeller();
    const { listing, guaranteeId, amountVnd } = await addAccepted(own.userId);
    const publish = { action: 'publish', reason: 'Đủ ký quỹ' };
    const isShown = async () => (await bed.get(`products/${listing.id}`, {})).status === 200;
    const early = await bed.moderate(listing, publish);
    expect(early.status).toBe(409);
    expect(early.body).toMatchObject({ reason: 'PARTNER_GUARANTEE_REQUIRED' });
    expect(await isShown()).toBe(false);

    const receipt = { guaranteeId, kind: 'receipt', amountVnd, externalReference: newReference() };
    await record(listing.id, receipt).expect(200);
    await bed.takeEvents();
    const published = (await bed.moderate(listing, publish).expect(200)).body as IListingView;
    expect(published).toMatchObject({ status: 'published' });
    expect(published.events.at(-1)).toMatchObject({ action: 'published', details: { reason: 'Đủ ký quỹ' } });
    expect(await bed.takeEvents()).toMatchObject([
      { type: 'marketplace.ListingModerated.v1', decision: 'publish', sellerUserId: own.userId },
    ]);
    const seen = await bed.get(`products/${listing.id}`, {});
    expect(seen.body).toMatchObject({ partnerId: own.partnerId, stock: 1, salePriceVnd: 150_001, isHoldable: false });
    expect((await bed.moderate(published, publish)).status).toBe(409);

    await bed.moderate(published, { action: 'hide', reason: 'Đã bán' }).expect(200);
    expect(await isShown()).toBe(false);
    const refund = { ...receipt, kind: 'refund', externalReference: newReference(), bankVerified: true };
    expect((await record(listing.id, refund)).body).toMatchObject({ reason: 'PARTNER_GUARANTEE_OBLIGATIONS' });
    await record(listing.id, { ...refund, obligationsSettled: true }).expect(200);
    expect((await bed.guaranteesOf(listing.id)).guarantees[0]).toMatchObject({ heldVnd: 0 });
  });

  it('hides what is on sale when the seller is suspended', async () => {
    const own = await bed.addSeller();
    const { listing, guaranteeId, amountVnd } = await addAccepted(own.userId);
    const receipt = { guaranteeId, kind: 'receipt', amountVnd, externalReference: newReference() };
    await record(listing.id, receipt).expect(200);
    await bed.moderate(listing, { action: 'publish', reason: 'Đủ ký quỹ' }).expect(200);
    await bed.decide(own.partnerId, { action: 'suspend', expectedVersion: 2 }).expect(200);
    expect((await bed.get(`products/${listing.id}`, {})).status).toBe(404);
  });

  it('never counts a bank reference that is in any ledger of the shop', async () => {
    const [one, other] = [await addAccepted(), await addAccepted()];
    const externalReference = newReference();
    const receipt = { kind: 'receipt', amountVnd: one.amountVnd, externalReference };
    await record(one.listing.id, { ...receipt, guaranteeId: one.guaranteeId }).expect(200);
    const reused = await record(other.listing.id, { ...receipt, guaranteeId: other.guaranteeId });
    expect(reused.status).toBe(409);
    expect(reused.body).toMatchObject({ reason: 'PAYMENT_REFERENCE_REUSED' });

    const paid = newReference();
    await bed.run(
      `WITH bought AS (
         INSERT INTO orders."order" (subtotal_vnd, total_vnd, recipient_name, phone, address, city, created_at, updated_at)
         VALUES (1, 1, '-', '-', '-', '-', now(), now()) RETURNING id)
       INSERT INTO payments.order_receipt (order_id, amount_vnd, external_reference, actor_user_id, reason)
       SELECT id, 1, :paid, :adminId, 'x' FROM bought`,
      { paid, adminId: ADMIN_ID },
    );
    const taken = await record(other.listing.id, {
      ...receipt,
      guaranteeId: other.guaranteeId,
      externalReference: paid.toLowerCase(),
    });
    expect(taken.body).toMatchObject({ reason: 'PAYMENT_REFERENCE_REUSED' });
  });

  it('withdraws unpaid terms without inventing money, and then allows a new revision', async () => {
    const { listing, guaranteeId, amountVnd } = await addAccepted();
    const cancel = { action: 'cancel', guaranteeId };
    await Promise.all([act(listing.id, cancel), act(listing.id, cancel)]);
    const view = await bed.guaranteesOf(listing.id);
    expect(view).toMatchObject({ transfer: null, guarantees: [{ isCancelled: true, transfers: [] }] });
    const { events } = (await bed.get(`admin/partner-listings/${listing.id}`, admin)).body as IListingView;
    expect(events.filter(({ action }) => action === 'guarantee_cancelled')).toHaveLength(1);
    const late = { guaranteeId, kind: 'receipt', amountVnd, externalReference: newReference() };
    expect((await record(listing.id, late)).status).toBe(409);
    const edit = { ...content, action: 'edit', photoIds: listing.photos.map(({ id }) => id) };
    await bed.act(listing, seller.userId, edit).expect(200);
  });

  it('keeps the money after a suspension, and while a sale is not settled', async () => {
    const { userId, partnerId } = await bed.addSeller();
    const { listing, guaranteeId, amountVnd } = await addAccepted(userId);
    await bed.decide(partnerId, { action: 'suspend', expectedVersion: 2 }).expect(200);
    const receipt = { guaranteeId, kind: 'receipt', amountVnd, externalReference: newReference() };
    await record(listing.id, receipt).expect(200);
    await bed.moderate(listing, { action: 'hide', reason: 'Rút hàng' }).expect(200);
    await bed.addSale(listing.id);
    const refund = { ...receipt, kind: 'refund', externalReference: newReference(), bankVerified: true };
    const refused = await record(listing.id, refund);
    expect(refused.status).toBe(409);
    expect(refused.body).toMatchObject({ reason: 'PARTNER_GUARANTEE_OBLIGATIONS' });
    expect((await bed.guaranteesOf(listing.id)).guarantees[0]).toMatchObject({ heldVnd: amountVnd });
  });

  it('blocks another payout account and the closing of the account until it is settled', async () => {
    const { userId, partnerId } = await bed.addSeller();
    await addAccepted(userId);
    const common = { expectedVersion: 2, reason: 'x', termsAccepted: true };
    const bank = { bankName: 'Khác', bankAccount: '12345678', accountHolder: application.accountHolder };
    const evidenceIds = [await bed.addEvidence(userId, 'partner_bank')];
    for (const body of [
      { ...common, action: 'request_close' },
      { ...common, action: 'request_bank_change', bank, evidenceIds },
    ]) {
      const refused = await bed.post(`partners/application/${partnerId}/actions`, customer(userId), body);
      expect(refused.status).toBe(409);
      expect(refused.body).toMatchObject({ reason: 'PARTNER_OBLIGATIONS_OPEN' });
    }
  });

  it('keeps the accepted terms when the owner changes the rounding, and asks again for the new version', async () => {
    const { listing } = await addAccepted();
    const next = await bed.addApprovedListing(seller.userId, { priceVnd: 150_005 });
    const before = await consentFor(next);
    await bed.approvePolicy('nearest');
    expect((await act(next.id, before)).body).toMatchObject({ reason: 'PARTNER_STATE_CHANGED' });
    const consent = await consentFor(next);
    expect(consent).toMatchObject({ requiredVnd: 15_001, policyVersion: before.policyVersion + 1 });
    await act(next.id, consent).expect(200);
    const [kept] = (await bed.guaranteesOf(listing.id)).guarantees;
    expect(kept!.terms).toMatchObject({ policyVersion: before.policyVersion, requiredVnd: 15_001 });
  });

  it('is protected by the database', async () => {
    const { guaranteeId } = await addAccepted();
    await expect(
      bed.run('UPDATE marketplace.partner_guarantee SET required_vnd = 1 WHERE id = :guaranteeId', { guaranteeId }),
    ).rejects.toThrow(/append-only/);
  });

  it('is for the owner of the listing, and the money for admins only', async () => {
    const { listing, guaranteeId, amountVnd } = await addAccepted();
    const strangerId = (await bed.addSeller()).userId;
    const path = `partners/listings/${listing.id}/guarantee`;
    expect((await bed.get(path, {})).status).toBe(401);
    expect((await act(listing.id, { action: 'cancel', guaranteeId }, {})).status).toBe(401);
    expect((await bed.get(path, customer(strangerId))).status).toBe(404);
    expect((await act(listing.id, { action: 'cancel', guaranteeId }, customer(strangerId))).status).toBe(404);
    const body = { guaranteeId, kind: 'receipt', amountVnd, externalReference: newReference() };
    for (const [actor, status] of [
      [{}, 401],
      [seller.actor, 403],
      [staff, 403],
    ] as const) {
      expect((await bed.get(`admin/partner-listings/${listing.id}/guarantee`, actor)).status).toBe(status);
      expect((await record(listing.id, body, actor)).status).toBe(status);
    }
    const foreign = await addAccepted();
    expect((await record(foreign.listing.id, body)).status).toBe(404);
  });

  it.each<object>([
    { moneyVerified: false },
    { amountVnd: 1.5 },
    { externalReference: 'short' },
    { kind: 'bonus' },
    { reason: ' ' },
  ])('refuses a transfer with %o', async (wrong) => {
    const body = { guaranteeId: 1, kind: 'receipt', amountVnd: 1, externalReference: newReference(), ...wrong };
    expect((await record(1, body)).status).toBe(400);
  });
});
