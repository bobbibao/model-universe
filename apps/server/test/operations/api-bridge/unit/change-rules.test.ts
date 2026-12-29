import { beforeAll, expect, it } from 'vitest';
import { InvalidRequestError } from '#common/domain/errors.js';
import { ApiDocument } from '#platform/http/api-document.js';
import { changeRuleOf, isDoneAtOnce } from '#modules/operations/api-bridge/policies/change-rules.policy.js';
import { hasLabel } from '#modules/operations/api-bridge/policies/change-summary.policy.js';
import { assertBody } from '#modules/operations/api-bridge/policies/operation-input.policy.js';
import { type IOperation, OperationCatalogue } from '#modules/operations/api-bridge/services/operation.catalogue.js';
import { LOAD_TIMEOUT_MS, readApiDocument } from '../api-document.js';

let catalogue: OperationCatalogue;
type Change = IOperation & { readonly audience: 'admin' | 'shop' };
let changes: Change[];
beforeAll(async () => {
  const document = await readApiDocument();
  const source = new ApiDocument();
  source.read = () => document;
  catalogue = new OperationCatalogue(source);
  changes = (['admin', 'shop'] as const).flatMap((audience) =>
    [...catalogue.all(audience).values()]
      .filter(({ method }) => method !== 'get')
      .map((operation) => ({ ...operation, audience })),
  );
}, LOAD_TIMEOUT_MS);

interface ISchema {
  readonly properties?: Readonly<Record<string, ISchema>>;
  readonly items?: ISchema;
  readonly anyOf?: readonly ISchema[];
  readonly oneOf?: readonly ISchema[];
  readonly allOf?: readonly ISchema[];
}
/** The names of all fields, also of the objects inside. */
const fieldsOf = ({ properties = {}, items, anyOf = [], oneOf = [], allOf = [] }: ISchema): string[] => [
  ...Object.keys(properties),
  ...[...Object.values(properties), ...(items ? [items] : []), ...anyOf, ...oneOf, ...allOf].flatMap(fieldsOf),
];

it('knows of every change whether it is done at once or confirmed, and never both', () => {
  // A new route stops here until somebody puts it into `change-rules.policy.ts` or `own-change-rules.policy.ts`.
  const undecided = changes.filter(({ id }) => isDoneAtOnce(id) === (changeRuleOf(id) !== undefined));
  expect(undecided.map(({ id }) => id)).toEqual([]);
});

it('looks only at reads there are', () => {
  const input = {
    ids: [1],
    items: [{ productId: 1 }],
    orderIds: [1],
    productIds: [1],
    fromProductId: 1,
    change: { key: 'x' },
  };
  const looks = changes.flatMap(({ id, audience }) =>
    (changeRuleOf(id)?.looks?.(input) ?? []).map(({ operation }) => catalogue.get(operation, audience)),
  );
  expect(looks.length).toBeGreaterThan(20);
  expect(looks.filter(({ method }) => method !== 'get')).toEqual([]);
});

it('compares all of a long list, or does not take it', () => {
  const orderIds = Array.from({ length: 51 }, (_, index) => index + 1);
  const looks = changeRuleOf('AdminOrder.confirm')?.looks;
  expect(looks?.({ orderIds: orderIds.slice(1) })).toHaveLength(50);
  expect(() => looks?.({ orderIds })).toThrow(/at most 50/);
});

it('has a word for every field of a change that needs a code, and of every change of a customer', () => {
  const unnamed = changes
    .filter(({ id, audience }) => {
      const rule = changeRuleOf(id);
      return rule !== undefined && (audience === 'shop' || Boolean(rule.isCodeRequired));
    })
    .flatMap(({ id, parameters, body }) =>
      [...parameters.map(({ name }) => name), ...fieldsOf(body ?? {})]
        .filter((name) => !hasLabel(name))
        .map((name) => `${id}: ${name}`),
    );
  expect(unnamed).toEqual([]);
});

it('checks every body before anybody confirms it', () => {
  const withBody = changes.filter(({ body }) => body !== null);
  expect(withBody.length).toBeGreaterThan(80);
  const failures = withBody.flatMap((operation) => {
    const required = Object.fromEntries(operation.parameters.map(({ name }) => [name, 1]));
    try {
      assertBody(operation, required);
      return [];
    } catch (error) {
      return error instanceof InvalidRequestError ? [] : [`${operation.id}: ${String(error)}`];
    }
  });
  expect(failures).toEqual([]);
});

it.each([
  ['AdminRefund.decide', { isApproved: true }, true],
  ['AdminRefund.decide', { isApproved: false }, false],
  ['AdminBuyback.act', { action: 'approve_trade_refund' }, true],
  ['AdminBuyback.act', { action: 'cancel' }, false],
  ['AdminPartnerListing.recordTransfer', { kind: 'receipt' }, false],
  ['AdminPartnerListing.recordTransfer', { kind: 'refund' }, true],
  ['AdminPawnDisposal.pay', { kind: 'repayment' }, false],
  ['AdminPawnDisposal.pay', { kind: 'surplus' }, true],
  ['AdminAgentProposals.decide', { decision: 'approve', optionId: 'a' }, false],
  ['AdminAgentProposals.decide', { decision: 'approve', optionId: 'a', confirmTotalVnd: 5 }, true],
  ['AdminReturn.fulfill', { isMoneyVerified: true }, true],
])('%s with %o asks for a code: %s', (id, input, isAsked) => {
  const rule = changeRuleOf(id)?.isCodeRequired;
  expect(typeof rule === 'function' && rule(input)).toBe(isAsked);
});
