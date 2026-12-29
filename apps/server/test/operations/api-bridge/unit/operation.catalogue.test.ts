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

/** Every operation of the admin site, by the id the tools use. */
const adminOperations = () =>
  Object.entries(document.paths)
    .filter(([path]) => path.startsWith('/api/v1/admin/'))
    .flatMap(([, { get, post, put, patch, delete: remove }]) => [get, post, put, patch, remove])
    .flatMap((operation) => operation?.operationId ?? [])
    .map((id) => id.replace('Controller_', '.').replace(/_v1$/, ''));

it('has every operation of the admin site, or a reason why not', () => {
  const missing = adminOperations().filter((id) => !catalogue.all().has(id));
  expect(missing.toSorted()).toEqual(LEFT_OUT);
});

it('gives everything an area, except what everybody may read', () => {
  const open = [...catalogue.all().values()].filter(({ area }) => area === null);
  expect(open.filter(({ method, path }) => method !== 'get' || path.startsWith('/api/v1/admin/'))).toEqual([]);
  expect(open.map(({ id }) => id)).toContain('Product.list');
});

it('leaves out the sign-in, the webhooks and what a customer does alone', () => {
  const paths = [...catalogue.all().values()].map(({ path }) => path);
  expect(paths.filter((path) => /auth|payos|oauth|well-known|push|client-errors/.test(path))).toEqual([]);
  expect(paths.filter((path) => path.startsWith('/api/v1/me'))).toEqual([]);
});

it.each([
  ['orders waiting to be shipped', 'AdminOrder.list'],
  ['refunds', 'AdminRefund.list'],
  ['profit of a period', 'AdminReports.business'],
  ['pawn contracts', 'AdminPawn.list'],
  ['who changed something audit log', 'AdminAuditEvents.list'],
  ['ad campaigns', 'AdminMarketing.campaigns'],
  ['proposals of the agent that wait', 'AdminAgentProposals.list'],
  ['customer accounts', 'AdminAccount.list'],
])('finds "%s"', (words, id) => {
  expect(catalogue.search(words, 8).map((found) => found.id)).toContain(id);
});
