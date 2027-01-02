import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { changeRuleOf } from '#modules/operations/api-bridge/policies/change-rules.policy.js';
import { OperationCatalogue } from '#modules/operations/api-bridge/index.js';
import { type AccountTestbed, createAccountTestbed } from '../account-testbed.js';
import { OWN_ROWS } from '../own-rows.js';

const account = { bank: '970422', holder: 'NGUYEN VAN MAU', number: '0012345678' };
const money = { account, amountVnd: 10_000, reason: 'Không cần nữa' };
const recipient = { recipientName: 'Nguyễn An', phone: '0901234567', address: '12 Lê Lợi', city: 'TP.HCM' };
const expectedVersion = 1;
const details = 'Tôi muốn hỏi lại shop';

/** Every operation about one thing of a customer, by the name of its id, with what else it asks for. */
const OPERATIONS: Readonly<Record<string, Readonly<Record<string, object>>>> = {
  addressId: {
    'Addresses.change': { label: 'Của tôi', shipping: recipient, expectedVersion },
    'Addresses.remove': { expectedVersion },
  },
  claimId: { 'Claims.get': {}, 'Claims.update': { action: 'cancel' } },
  contractId: {
    'Pawn.get': {},
    'Pawn.act': { action: 'cancel', details, expectedVersion: 0 },
    'Pawn.addEvidence': { evidenceIds: [1], expectedVersion: 0 },
    'Pawn.decideDisposal': { decision: 'withdraw', details, expectedVersion: 0 },
    'Pawn.requestCreditRefund': money,
  },
  factId: { 'CustomerMemory.forget': {} },
  fileId: { 'Upload.read': {} },
  itemId: { 'Wishlist.remove': {} },
  listingId: {
    'PartnerListing.get': {},
    'PartnerListing.act': { action: 'hide', expectedVersion },
    'ListingGuarantee.get': {},
    'ListingGuarantee.act': { action: 'cancel', guaranteeId: 1 },
  },
  noticeId: { 'Notices.markRead': {} },
  orderId: {
    'Order.get': {},
    'Order.cancel': { reason: details },
    'OrderPayment.status': {},
    'OrderPayment.createLink': {},
    'OrderPayment.reconcile': {},
    'OrderRefund.request': money,
    'OwnMeeting.requestChange': { date: '2030-01-05', slot: '09-12' },
    'OwnShipment.list': {},
    'OwnShipment.refresh': {},
    'Return.options': {},
  },
  partnerId: {
    'Partner.act': { action: 'request_close', reason: details, termsAccepted: true, expectedVersion },
  },
  redemptionId: { 'Membership.requestDelivery': { shipping: recipient } },
  requestId: { 'Buyback.get': {}, 'Buyback.act': { action: 'cancel', details, expectedVersion: 0 } },
  reservationId: {
    'Reservation.get': {},
    'Reservation.attachEvidence': { evidenceIds: [1] },
    'Reservation.cancel': { reason: details },
    'Reservation.cancelDelivery': {},
    'Reservation.dispute': { reason: details },
    'Reservation.pay': { amountVnd: 200_000 },
    'Reservation.reconcile': {},
    'Reservation.requestDelivery': { deliveryMethod: 'delivery', recipient },
    'Reservation.requestRefund': money,
  },
  returnId: {
    'Return.get': {},
    'Return.addEvidence': { evidenceIds: [1] },
    'Return.answer': { decision: 'accepted', expectedVersion },
  },
  sessionId: { 'Checkout.get': {}, 'Checkout.cancel': {} },
};
const CASES = Object.entries(OPERATIONS).flatMap(([name, operations]) =>
  Object.entries(operations).map(([operation, input]) => ({ name, operation, input })),
);
/** What everybody may see: its id is no secret. */
const FOR_EVERYBODY = new Set([
  ...[
    'Coupons.preview',
    'Parts.get',
    'Product.get',
    'Product.listCombinations',
    'Product.listRelated',
    'Promotions.claimMission',
  ],
  ...['Promotions.saveVoucher', 'Restocks.follow', 'Reviews.eligibility', 'Reviews.listOfProduct', 'Sales.get'],
  ...['Seller.get', 'Valuation.get'],
]);
const NOBODY = 987_654_321;

let bed: AccountTestbed;
beforeAll(async () => {
  bed = await createAccountTestbed();
});
afterAll(() => bed.app.close());

const rowOf = async (name: string, id: number) =>
  (await bed.readRows(`SELECT * FROM ${OWN_ROWS[name]!.table} WHERE id = :id`, { id }))[0];

/** The answer without what is different in every answer. */
const run = async (token: string, operation: string, input: object, id: number) => {
  const isRead = bed.app.get(OperationCatalogue, { strict: false }).get(operation, 'shop').method === 'get';
  const kind = isRead ? 'read' : changeRuleOf(operation) ? 'agree' : 'change';
  const { text } = await bed[kind](token, operation, input);
  return text.replace(/"reference":"\w+"/, '').replaceAll(new RegExp(String.raw`\b${id}\b`, 'g'), '#');
};

it('knows every operation about one thing of a customer', () => {
  const all = bed.app.get(OperationCatalogue, { strict: false }).all('shop').values();
  const withId = [...all].filter(({ parameters }) => parameters.some(({ in: place }) => place === 'path'));
  const known = new Set([...FOR_EVERYBODY, ...CASES.map(({ operation }) => operation)]);
  // A new route with an id stops here until its case is above.
  expect(withId.map(({ id }) => id).filter((id) => !known.has(id))).toEqual([]);
});

describe('somebody else hears what they would hear about nothing at all', () => {
  it.each(CASES)('$operation', async ({ name, operation, input }) => {
    const ownerId = await bed.addUser('USER');
    const id = await OWN_ROWS[name]!.add(bed.sequelize, ownerId, await bed.addKit());
    const before = await rowOf(name, id);
    const stranger = await bed.connectCustomer(await bed.addUser('USER'));
    const nothing = await run(stranger, operation, { ...input, [name]: NOBODY }, NOBODY);
    expect(nothing).not.toContain('does not take');
    expect(await run(stranger, operation, { ...input, [name]: id }, id)).toBe(nothing);
    expect(await rowOf(name, id)).toEqual(before);

    const owned = await run(await bed.connectCustomer(ownerId), operation, { ...input, [name]: id }, id);
    const hasChanged = JSON.stringify(await rowOf(name, id)) !== JSON.stringify(before);
    // Else the case above would prove nothing.
    expect(hasChanged || owned !== nothing).toBe(true);
    expect(owned).not.toContain('Something went wrong');
  });
});
