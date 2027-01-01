import { beforeAll, expect, it } from 'vitest';
import { ApiDocument } from '#platform/http/api-document.js';
import type { IAnswerSchema } from '#modules/operations/api-bridge/policies/personal-fields.policy.js';
import { OperationCatalogue } from '#modules/operations/api-bridge/services/operation.catalogue.js';
import { LOAD_TIMEOUT_MS, readApiDocument } from '../api-document.js';

/** Names of fields that say who somebody is, how to reach them, what they wrote or where their money goes. */
const TELLING =
  /^(phones?|e?mail|address(es)?|street|ward|district|city|commune|(province|district|commune)Code|latitude|longitude|firstName|lastName|legalName|recipient(Name)?|avatar|company|message|customerNote|handoverCode|pickupAddress|originalName|maskedAccount|(bank)?Account(Number|Hash|Holder|Name)?|holder(Name)?)$/i;
/** Beside one of these a `name` is the name of a person. */
const CONTACT = /^(phone|email)$/;

/** Fields with such a name, and values of any form, that a person has looked at: nothing of a customer is in them. */
const REVIEWED = [
  // The shop itself: its warehouses, showroom and the account customers pay to.
  /^DeliverySetup\.setup:/,
  /^AdminOrderPayment\.status:(link|receivingAccount)\./,
  /:(transfer|differenceTransfer|redeemTransfer)\.account\./,
  /^AdminMcp\.get:address$/,
  // Texts of the shop, errors of the site, and the pictures of a product for sale.
  /^AdminMarketingDrafts\.\w+:(items\.)?content\.message$/,
  /^AdminNotifications\.listNotices:items\.message$/,
  /^AdminIncidents\.\w+:items\.(latest\.)?message$/,
  /^AdminPartnerListing\.get:photos\.originalName$/,
  // Rules, terms and models as they were then.
  /\.?(settings|modelSnapshot|benefitSnapshot|rewardSnapshot|snapshot|acceptedTerms|placements)\.\*$/,
  /^AdminAgentSettings\.get:/,
  /^AdminAgentProposals\.get:options\.actions\.body\.\*$/,
  /^AdminCustomers\.read:loyalty\.history\.details\.\*$/,
];

type Document = Awaited<ReturnType<typeof readApiDocument>>;
let document: Document;
beforeAll(async () => {
  document = await readApiDocument();
}, LOAD_TIMEOUT_MS);

const isAnything = (schema: IAnswerSchema): boolean =>
  !['type', '$ref', 'anyOf', 'oneOf', 'allOf', 'enum', 'const', 'properties'].some((key) => key in schema);

/** Where an answer may tell something of a person without `personal()`. */
const unmarkedIn = (schema: IAnswerSchema, components: Readonly<Record<string, IAnswerSchema>>): string[] => {
  const found: string[] = [];
  const visit = (current: IAnswerSchema, path: readonly string[], isTelling: boolean, within: readonly string[]) => {
    if (current['x-personal']) return;
    const name = current.$ref?.split('/').at(-1);
    if (name !== undefined) {
      if (!within.includes(name)) visit(components[name]!, path, isTelling, [...within, name]);
      return;
    }
    const { properties = {}, additionalProperties, items } = current;
    const parts = [
      ...(items ? [items] : []),
      ...(current.anyOf ?? []),
      ...(current.oneOf ?? []),
      ...(current.allOf ?? []),
    ];
    for (const part of parts) visit(part, path, isTelling, within);
    const isPerson = Object.keys(properties).some((key) => CONTACT.test(key));
    for (const [key, field] of Object.entries(properties))
      visit(field, [...path, key], TELLING.test(key) || (isPerson && key === 'name'), within);
    if (typeof additionalProperties === 'object') visit(additionalProperties, [...path, '*'], false, within);
    const isObject = Object.keys(properties).length > 0 || typeof additionalProperties === 'object';
    if (isAnything(current) || (isTelling && !isObject && parts.length === 0)) found.push(path.join('.'));
  };
  visit(schema, [], false, []);
  return [...new Set(found)];
};

it('marks everything that tells who a customer or a partner is', () => {
  const source = new ApiDocument();
  source.read = () => document;
  const components = document.components!.schemas as Readonly<Record<string, IAnswerSchema>>;
  const reads = [...new OperationCatalogue(source).all('admin').values()].filter(
    ({ area, method, personal }) => area !== null && method === 'get' && personal !== 'whole',
  );
  const unmarked = reads.flatMap(({ id, path }) => {
    const answers = Object.entries(document.paths[path]!.get!.responses).filter(([status]) => status.startsWith('2'));
    const { content = {} } = (answers[0]?.[1] ?? {}) as { content?: Record<string, { schema: IAnswerSchema }> };
    const schema = content['application/json']?.schema;
    return schema ? unmarkedIn(schema, components).map((field) => `${id}:${field}`) : [];
  });
  expect(unmarked.filter((field) => !REVIEWED.some((known) => known.test(field)))).toEqual([]);
  // An entry nobody needs any more goes.
  expect(REVIEWED.filter((known) => !unmarked.some((field) => known.test(field)))).toEqual([]);
});

it('has no other form of answer than those that are looked at', () => {
  const source = new ApiDocument();
  source.read = () => document;
  const others = [...new OperationCatalogue(source).all('admin').values()].flatMap(({ id, path, method, personal }) => {
    if (method !== 'get' || personal === 'whole') return [];
    const answers = Object.values(document.paths[path]!.get!.responses) as { content?: object }[];
    return Object.keys(answers[0]!.content ?? {}).flatMap((type) =>
      type === 'application/json' ? [] : [`${id} ${type}`],
    );
  });
  expect(others.toSorted()).toEqual([
    'AdminCompetitorPrices.template text/csv',
    // A link to the admin site, where the person is signed in.
    'PrintCenter.labels application/pdf',
  ]);
});
