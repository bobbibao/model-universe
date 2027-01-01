import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { IPartnerView } from '#modules/partners/marketplace/application/partners/queries/partner.view.js';
import {
  admin,
  application,
  createMarketplaceTestbed,
  customer,
  type MarketplaceTestbed,
  staff,
} from '../marketplace-testbed.js';

let bed: MarketplaceTestbed;
beforeAll(async () => {
  bed = await createMarketplaceTestbed();
});
afterAll(() => bed.app.close());
beforeEach(() => bed.takeEvents());

const own = async (userId: number) =>
  ((await bed.get('partners/application', customer(userId))).body as { partner: IPartnerView | null }).partner!;
const actOn = (partnerId: number, userId: number, body: object) =>
  bed.post(`partners/application/${partnerId}/actions`, customer(userId), body);
const newBank = { bankName: 'Ngân hàng Mới', bankAccount: '9988776655', accountHolder: application.accountHolder };
const bankChange = async (userId: number, expectedVersion: number) => ({
  action: 'request_bank_change',
  expectedVersion,
  bank: newBank,
  evidenceIds: [await bed.addEvidence(userId, 'partner_bank')],
  reason: 'Đổi ngân hàng',
  termsAccepted: true,
});

describe('an application', () => {
  it('is stored once for one key, also when both requests arrive together', async () => {
    const userId = await bed.newCustomer();
    expect((await bed.get('partners/application', customer(userId))).body).toEqual({ partner: null });
    const evidenceIds = [await bed.addEvidence(userId)];
    const key = randomUUID();
    await Promise.all([bed.apply(userId, { evidenceIds }, key), bed.apply(userId, { evidenceIds }, key)]);
    await bed.run('TRUNCATE platform.idempotency_key');
    const again = await bed.apply(userId, { evidenceIds }, key);
    expect(again.status).toBe(201);
    const { partner } = again.body as { partner: IPartnerView };
    expect(partner).toMatchObject({ status: 'submitted', version: 1, application, maxListings: null });
    expect(partner.events.map(({ action }) => action)).toEqual(['submitted']);
    expect(partner.evidence.map(({ id }) => id)).toEqual(evidenceIds);
    expect(partner).not.toHaveProperty('requestDigest');
    expect(partner.evidence[0]).not.toHaveProperty('diskKey');
    expect(await bed.takeEvents()).toEqual([
      {
        type: 'marketplace.PartnerReviewRequested.v1',
        partnerId: partner.id,
        version: 1,
        subject: 'application',
      },
    ]);
    const other = await bed.apply(userId, { evidenceIds });
    expect(other.status).toBe(409);
  });

  it("refuses somebody else's documents and those for another purpose, and keeps nothing", async () => {
    const [userId, otherId] = [await bed.newCustomer(), await bed.newCustomer()];
    const stolen = await bed.addEvidence(otherId);
    const wrong = await bed.addEvidence(userId, 'pawn');
    for (const id of [stolen, wrong]) expect((await bed.apply(userId, { evidenceIds: [id] })).status).toBe(404);
    expect((await bed.get('partners/application', customer(userId))).body).toEqual({ partner: null });
    expect(await bed.takeEvents()).toEqual([]);
  });

  it.each<object>([
    { termsAccepted: false },
    { evidenceIds: [] },
    { evidenceIds: [1, 2, 3, 4] },
    { application: { ...application, phone: 'x' } },
    { application: { ...application, bankAccount: '12' } },
    { application: { ...application, legalName: ' ' } },
  ])('is refused with %o', async (wrong) => {
    expect((await bed.apply(await bed.newCustomer(), wrong)).status).toBe(400);
  });

  it('is only for customers', async () => {
    const refused = await bed.post('partners/application', admin, {
      application,
      evidenceIds: [1],
      termsAccepted: true,
    });
    expect(refused.status).toBe(403);
  });
});

describe('a review', () => {
  it('asks for corrections, and shows the documents of the current revision only', async () => {
    const userId = await bed.newCustomer();
    await bed.apply(userId);
    const { id } = await own(userId);
    await bed.takeEvents();
    await bed.decide(id, { action: 'request_changes', expectedVersion: 1 }).expect(200);
    expect(await bed.takeEvents()).toEqual([
      {
        type: 'marketplace.PartnerDecided.v1',
        partnerId: id,
        sellerUserId: userId,
        version: 2,
        decision: 'request_changes',
        status: 'changes_requested',
        reason: 'Đã kiểm tra',
      },
    ]);
    const evidenceIds = [await bed.addEvidence(userId)];
    const revision = { action: 'revise', expectedVersion: 2, application, evidenceIds, termsAccepted: true };
    const revised = await actOn(id, userId, revision);
    expect(revised.status).toBe(200);
    const { partner } = revised.body as { partner: IPartnerView };
    expect(partner).toMatchObject({ status: 'submitted', version: 3 });
    expect(partner.evidence.map((file) => file.id)).toEqual(evidenceIds);
  });

  it('verifies identity and bank separately, for the version the admin saw', async () => {
    const userId = await bed.newCustomer();
    await bed.apply(userId);
    const { id } = await own(userId);
    const verify = {
      action: 'verify',
      expectedVersion: 1,
      identityVerified: true,
      bankVerified: true,
      maxListings: 3,
      maxListingValueVnd: 2_000_000,
    };
    expect((await bed.decide(id, { ...verify, bankVerified: false })).status).toBe(400);
    expect((await bed.decide(id, { ...verify, maxListings: 0 })).status).toBe(400);
    expect((await bed.decide(id, { ...verify, expectedVersion: 5 })).status).toBe(409);
    const answers = await Promise.all([bed.decide(id, verify), bed.decide(id, verify)]);
    expect(answers.map(({ status }) => status).toSorted()).toEqual([200, 409]);
    const seen = await bed.get(`admin/partners/${id}`, admin);
    expect(seen.body).toMatchObject({
      status: 'verified',
      maxListings: 3,
      identityVerifiedAt: expect.any(String),
      bankVerifiedAt: expect.any(String),
      account: { id: userId, name: 'Khách Mẫu', phone: '0900000000' },
    });
    const revise = { action: 'revise', expectedVersion: 2, application, evidenceIds: [1], termsAccepted: true };
    expect((await actOn(id, userId, revise)).status).toBe(409);
  });

  it('suspends a seller, takes their goods off sale, and restores only the seller', async () => {
    const { userId, partnerId } = await bed.addSeller();
    const listing = await bed.addListing(userId);
    await bed.run(`UPDATE products.product SET listing_status = 'published' WHERE id = :id`, { id: listing.id });
    await bed.decide(partnerId, { action: 'suspend', expectedVersion: 2 }).expect(200);
    const hidden = await bed.get(`admin/partner-listings/${listing.id}`, admin);
    expect(hidden.body).toMatchObject({ status: 'hidden', version: 2, seller: { status: 'suspended' } });
    expect((hidden.body as { events: object[] }).events.at(-1)).toMatchObject({ action: 'seller_suspended' });
    const limits = { maxListings: 2, maxListingValueVnd: 1_500_000 };
    await bed.decide(partnerId, { action: 'restore', expectedVersion: 3, ...limits }).expect(200);
    expect(await own(userId)).toMatchObject({ status: 'verified', application, ...limits });
    expect((await bed.get(`admin/partner-listings/${listing.id}`, admin)).body).toMatchObject({ status: 'hidden' });
  });
});

describe('another payout account', () => {
  it('waits for an admin, stops selling, and replaces the old account only when it is verified', async () => {
    const { userId, partnerId } = await bed.addSeller();
    const listing = await bed.addListing(userId);
    await bed.run(`UPDATE products.product SET listing_status = 'published' WHERE id = :id`, { id: listing.id });
    await bed.takeEvents();

    const asked = await actOn(partnerId, userId, await bankChange(userId, 2));
    expect(asked.status).toBe(200);
    expect(asked.body).toMatchObject({
      partner: { application, bankVerifiedAt: null, pendingBankChange: { bank: newBank }, bankEvidence: [{}] },
    });
    expect(await bed.takeEvents()).toMatchObject([{ subject: 'bank_change', partnerId }]);
    expect((await bed.get(`partners/listings/${listing.id}`, customer(userId))).body).toMatchObject({
      status: 'hidden',
    });
    const blocked = await bed.createListing(userId);
    expect(blocked.status).toBe(409);
    expect(blocked.body).toMatchObject({ reason: 'PARTNER_VERIFICATION_REQUIRED' });

    await bed.decide(partnerId, { action: 'reject_bank_change', expectedVersion: 3 }).expect(200);
    expect(await own(userId)).toMatchObject({
      application,
      pendingBankChange: null,
      bankVerifiedAt: expect.any(String),
    });

    await actOn(partnerId, userId, await bankChange(userId, 4)).expect(200);
    const verify = { action: 'verify_bank_change', expectedVersion: 5 };
    expect((await bed.decide(partnerId, verify)).status).toBe(400);
    await bed.decide(partnerId, { ...verify, bankVerified: true }).expect(200);
    expect(await own(userId)).toMatchObject({ application: { ...application, ...newBank }, pendingBankChange: null });
  });

  it('needs a proof of the seller, and must be another account', async () => {
    const { userId, partnerId } = await bed.addSeller();
    const body = await bankChange(userId, 2);
    const stolen = await bed.addEvidence(await bed.newCustomer(), 'partner_bank');
    expect((await actOn(partnerId, userId, { ...body, evidenceIds: [stolen] })).status).toBe(404);
    const { bankName, bankAccount, accountHolder } = application;
    const same = await actOn(partnerId, userId, { ...body, bank: { bankName, bankAccount, accountHolder } });
    expect(same.status).toBe(400);
    expect((await own(userId)).version).toBe(2);
  });
});

describe('closing the own account', () => {
  const close = (expectedVersion: number) => ({
    action: 'request_close',
    expectedVersion,
    reason: 'Không bán nữa',
    termsAccepted: true,
  });

  it('is possible once nothing is owed, and erases nothing', async () => {
    const { userId, partnerId } = await bed.addSeller();
    const listing = await bed.addListing(userId);
    await bed.addSale(listing.id);
    const refused = await actOn(partnerId, userId, close(2));
    expect(refused.status).toBe(409);
    expect(refused.body).toMatchObject({ reason: 'PARTNER_OBLIGATIONS_OPEN' });
    await bed.run('DELETE FROM orders."order"');
    await actOn(partnerId, userId, close(2)).expect(200);
    expect(await own(userId)).toMatchObject({ status: 'closed', application });
    const limits = { maxListings: 1, maxListingValueVnd: 1 };
    expect((await bed.decide(partnerId, { action: 'restore', expectedVersion: 3, ...limits })).status).toBe(409);
  });
});

describe('the queue', () => {
  it('filters by status and public name, without private data, the newest first', async () => {
    const userId = await bed.newCustomer();
    const displayName = `100% Gunpla_${userId}`;
    await bed.apply(userId, { application: { ...application, displayName } });
    const second = await bed.newCustomer();
    await bed.apply(second, { application: { ...application, displayName } });
    // The same moment: only the id decides.
    await bed.run(`UPDATE marketplace.partner_profile SET created_at = now()`);
    const found = await bed.get(`admin/partners?status=submitted&q=${encodeURIComponent('100% GUNPLA_')}`, admin);
    expect(found.status).toBe(200);
    const { rows, count, summary } = found.body as { rows: { userId: number }[]; count: number; summary: object };
    expect(rows.map((row) => row.userId)).toEqual([second, userId]);
    expect(count).toBe(2);
    expect(summary).toHaveProperty('verified');
    expect(rows[0]).toMatchObject({ displayName, isBankChangePending: false });
    expect(rows[0]).not.toHaveProperty('application');
    expect((await bed.get('admin/partners?status=nonsense', admin)).status).toBe(400);
    expect((await bed.get('admin/partners?offset=-1', admin)).status).toBe(400);
  });
});

describe('access', () => {
  it("a seller never sees or changes somebody else's profile, whatever its state", async () => {
    const { partnerId } = await bed.addSeller();
    const strangerId = await bed.newCustomer();
    for (const body of [
      await bankChange(strangerId, 77),
      { action: 'request_close', expectedVersion: 77, reason: 'x', termsAccepted: true },
      { action: 'revise', expectedVersion: 77, application, evidenceIds: [1], termsAccepted: true },
    ])
      expect((await actOn(partnerId, strangerId, body)).status).toBe(404);
  });

  it('needs a signed-in person, and an admin for the decisions', async () => {
    const body = { application, evidenceIds: [1], termsAccepted: true };
    expect((await bed.get('partners/application', {})).status).toBe(401);
    expect((await bed.post('partners/application', {}, body)).status).toBe(401);
    expect((await bed.post('partners/application/1/actions', {}, {})).status).toBe(401);
    for (const [actor, status] of [
      [{}, 401],
      [customer(1), 403],
      [staff, 403],
    ] as const) {
      expect((await bed.get('admin/partners', actor)).status).toBe(status);
      expect((await bed.get('admin/partners/1', actor)).status).toBe(status);
      expect((await bed.decide(1, {}, actor)).status).toBe(status);
    }
    expect((await bed.get('admin/partners/2000000000', admin)).status).toBe(404);
  });
});

describe('the public page of a seller', () => {
  const read = (id: number) => request(bed.app.getHttpServer()).get(`/api/v1/sellers/${id}`);

  it('names a checked seller, says nothing else, and is there only while they may sell', async () => {
    const userId = await bed.newCustomer();
    const applied = await bed.apply(userId);
    const waiting = (applied.body as { partner: IPartnerView }).partner;
    await read(waiting.id).expect(404);

    const seller = await bed.addSeller();
    const id = seller.partnerId;
    expect((await read(id).expect(200)).body).toEqual({ id, displayName: application.displayName });

    await bed.run('UPDATE identity."user" SET is_active = false WHERE id = :userId', { userId: seller.userId });
    await read(id).expect(404);
    await bed.run('UPDATE identity."user" SET is_active = true WHERE id = :userId', { userId: seller.userId });
    await bed.run(`UPDATE marketplace.partner_profile SET status = 'restricted' WHERE id = :id`, { id });
    await read(id).expect(404);
    await bed.run(`UPDATE marketplace.partner_profile SET status = 'verified' WHERE id = :id`, { id });
    const { version } = await own(seller.userId);
    expect((await actOn(id, seller.userId, await bankChange(seller.userId, version))).status).toBe(200);
    await read(id).expect(404);
  });
});
