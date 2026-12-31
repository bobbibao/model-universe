import { beforeAll, expect, it } from 'vitest';
import { ApiDocument } from '#platform/http/api-document.js';
import { OperationCatalogue } from '#modules/operations/api-bridge/services/operation.catalogue.js';
import { LOAD_TIMEOUT_MS, readApiDocument } from '../api-document.js';

type Document = Awaited<ReturnType<typeof readApiDocument>>;

const catalogueOf = (document: Document): OperationCatalogue => {
  const source = new ApiDocument();
  source.read = () => document;
  return new OperationCatalogue(source);
};

/** Routes of the admin site an application does not get, each with its reason in `exceptions.policy.ts`. */
const LEFT_OUT = [
  ...['AdminAccount.changeRole', 'AdminApplicationChange.approve', 'AdminApplicationChange.get'],
  ...['AdminApplicationChange.refuse', 'AdminConnection.change', 'AdminConnection.list', 'AdminConnection.withdraw'],
  ...['AdminConnectionRequest.allow', 'AdminConnectionRequest.get', 'AdminConnectionRequest.refuse'],
  ...['AdminMcp.change', 'AdminNotifications.streamAlerts', 'AdminScope.assign', 'AdminSecondFactor.reset'],
  ...['AdminSession.beginSetup', 'AdminSession.confirmSetup', 'AdminSession.me', 'AdminSession.signIn'],
  ...['AdminSession.signOut', 'AdminSession.stepUp'],
];

let document: Document;
let catalogue: OperationCatalogue;
beforeAll(async () => {
  document = await readApiDocument();
  catalogue = catalogueOf(document);
}, LOAD_TIMEOUT_MS);

/** The same for customers. */
const LEFT_OUT_FOR_CUSTOMERS = [
  ...['Assistant.chat', 'ClientErrors.report', 'Connection.list', 'Connection.withdraw', 'ConnectionRequest.allow'],
  ...['ConnectionRequest.get', 'ConnectionRequest.refuse', 'Consent.record', 'Notices.stream', 'Notices.subscribe'],
  ...['Notices.unsubscribe', 'Password.change', 'Password.forgot', 'Password.reset', 'Recommendations.record'],
  ...['Registration.register', 'Registration.requestCode', 'Registration.verifyCode', 'Return.request'],
  ...['Session.me', 'Session.providers', 'Session.signIn', 'Session.signOut', 'Upload.complete', 'Upload.start'],
];

/** Every operation of the admin site or of the shop, by the id the tools use. */
const operationsOf = (audience: 'admin' | 'shop') =>
  Object.entries(document.paths)
    .filter(([path]) => path.startsWith('/api/v1/') && path.startsWith('/api/v1/admin/') === (audience === 'admin'))
    .flatMap(([, { get, post, put, patch, delete: remove }]) => [get, post, put, patch, remove])
    .flatMap((operation) => operation?.operationId ?? [])
    .map((id) => id.replace('Controller_', '.').replace(/_v1$/, ''));

it('has every operation of the admin site, or a reason why not', () => {
  const missing = operationsOf('admin').filter((id) => !catalogue.all('admin').has(id));
  expect(missing.toSorted()).toEqual(LEFT_OUT);
});

it('has every operation of the shop for customers, or a reason why not, and nothing of the admin site', () => {
  const known = catalogue.all('shop');
  expect(
    operationsOf('shop')
      .filter((id) => !known.has(id))
      .toSorted(),
  ).toEqual(LEFT_OUT_FOR_CUSTOMERS);
  expect([...known.values()].filter(({ path }) => path.includes('/admin/'))).toEqual([]);
  expect(() => catalogue.get('AdminOrder.list', 'shop')).toThrow(/There is no operation/);
});

it('gives customers without the right to an area only what everybody may do', () => {
  const open = [...catalogue.all('shop').values()].filter(({ area }) => area === null);
  const changes = open.filter(({ method }) => method !== 'get').map(({ id }) => id);
  expect(changes.toSorted()).toEqual(['Cart.delivery', 'ConditionCase.match', 'Contact.send']);
  // They answer guests too, and a signed-in person with something of their own.
  for (const id of ['Cart.quote', 'Promotions.promotions', 'Recommendations.list'])
    expect(catalogue.get(id, 'shop').area, id).not.toBeNull();
});

it('gives everything an area, except what everybody may read', () => {
  const open = [...catalogue.all('admin').values()].filter(({ area }) => area === null);
  expect(open.filter(({ method, path }) => method !== 'get' || path.startsWith('/api/v1/admin/'))).toEqual([]);
  expect(open.map(({ id }) => id)).toContain('Product.list');
});

it('leaves out the sign-in, the webhooks and what a customer does alone', () => {
  const paths = [...catalogue.all('admin').values()].map(({ path }) => path);
  expect(paths.filter((path) => /auth|payos|oauth|well-known|push|client-errors/.test(path))).toEqual([]);
  expect(paths.filter((path) => /^\/api\/v1\/(orders|addresses|connections)/.test(path))).toEqual([]);
});

it.each([
  ['orders waiting to be shipped', 'AdminOrder.list'],
  ['refunds', 'AdminRefund.list'],
  ['profit of a period', 'AdminReports.business'],
  ['pawn contracts', 'AdminPawn.list'],
  ['who changed something audit log', 'AdminAuditEvents.list'],
  ['ad campaigns', 'AdminMarketing.campaigns'],
  ['proposals of the agent that wait', 'AdminAgentProposals.list'],
  ['what the agent learned from finished proposals', 'AdminAgentCases.list'],
  ['publish a draft product', 'AdminProduct.edit'],
  ['put a hidden product on sale', 'AdminProduct.edit'],
  ['take a product off sale', 'AdminProduct.archive'],
  ['customer accounts', 'AdminAccount.list'],
])('finds "%s"', (words, id) => {
  expect(catalogue.search(words, 8, 'admin').map((found) => found.id)).toContain(id);
});

it.each([
  ['my orders', 'Order.list'],
  ['where is my parcel', 'OwnShipment.list'],
  ['saved addresses', 'Addresses.list'],
  ['cancel my order', 'Order.cancel'],
  ['pawn contracts', 'Pawn.list'],
  ['reservation deposit hold', 'Reservation.create'],
  ['sell my kit to the shop buyback', 'Buyback.submit'],
])('finds "%s" for a customer', (words, id) => {
  expect(catalogue.search(words, 8, 'shop').map((found) => found.id)).toContain(id);
});

it('says how many files each route takes', () => {
  const taken = [...catalogue.all('admin').values()].filter(({ files }) => files !== null);
  expect(Object.fromEntries(taken.map(({ id, maxFiles }) => [id, maxFiles]))).toEqual({
    'AdminMarketing.addAsset': 1,
    'AdminParts.uploadPictures': 10,
    'AdminProduct.uploadPictures': 10,
  });
});
