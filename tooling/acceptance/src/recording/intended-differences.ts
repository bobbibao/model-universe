import { businessAnswer } from './business-answer.ts';
import { isObject } from './is-object.ts';

interface IIntendedDifference {
  /** As the recording writes it: visitor, method and path. */
  readonly request: RegExp;
  /** The status today's shop answers with; without it, every one. */
  readonly today?: number;
  /** Which of these answers of today's shop are meant; without it, all of them. */
  readonly appliesTo?: (response: unknown) => boolean;
  /** The status the new server owes instead; what a success then holds is for the tests of its module to prove. `any`: nothing to compare. */
  readonly newServer: number | 'any';
  readonly reason: string;
}

const STAFF_READS = 'The staff table of the shop (`src/shared/staff-access.ts`) lets employees read these.';

/** The customer's unit is used, and is priced as a product that belongs to no model. */
const isUsedUnitWithoutModel = (response: unknown): boolean => {
  const answer = businessAnswer(response);
  const unit = isObject(answer) && 'conditionCase' in answer ? answer.conditionCase : answer;
  return isObject(unit) && unit.itemTypeKey === 'preowned' && unit.modelFamilyId === null && unit.productId !== null;
};
const USED_UNIT_PRICE =
  'A used unit of a product without a model is priced with S of a used one, never with S of a new one; ' +
  'without S of a used one the shop promises no price.';

const says = (text: RegExp) => (response: unknown) => text.test(JSON.stringify(response));
const isUnknownCode = says(/không tồn tại|KHONGCO/);
const isAboutTerms = says(/Chấp nhận đúng/);

/** The length of a page unless the request says otherwise. */
const PAGE = 10;

/** What the new server does not have: some on purpose, the rest until its module is merged. */
const NOT_BUILT: readonly (readonly [RegExp, string])[] = [
  [/ \/api\/notifications\/restocks\/run$/, 'The worker tells about restocked products by itself.'],
  [/ \/api\/reviews\/upload$/, 'Files of a review go through the uploads of every private file.'],
  [/ \/api\/admin\/analytics\/report$/, 'Three reports instead: placed-orders, products and customers.'],
  [/ \/api\/admin\/marketing\/suggest$/, 'The admin site asks the agent for texts through its gateway.'],
  [/ \/api\/admin\/product-condition-tree\/review$/, 'The list of products has them as the state `unplaced`.'],
  [/ \/api\/vouchers\/(?:monthly|add-ons)$/, 'Not part of the new storefront.'],
];

/** Every answer that is meant to differ from today's shop. Anything else that differs is a finding. */
export const INTENDED_DIFFERENCES: readonly IIntendedDifference[] = [
  ...NOT_BUILT.map(([request, reason]) => ({ request, newServer: 404, reason })),
  {
    request:
      /^staff GET \/api\/admin\/(?:reservations(?:\/expired)?|product-conditions|product-condition-tree(?:\/review)?)$/,
    today: 403,
    newServer: 200,
    reason: STAFF_READS,
  },
  {
    request: /^staff GET \/api\/admin\/(?:reservations\/<id>|returns\/<id>\/resolution)$/,
    today: 403,
    newServer: 404,
    reason: `${STAFF_READS} The record asked for does not exist.`,
  },
  {
    request: /^stranger POST \/api\/promotions\/missions\/share$/,
    newServer: 404,
    reason: 'Nobody can check that somebody shared the shop: a code that brings friends replaces the mission.',
  },
  {
    request: /^(?:customer|stranger) POST \/api\/(?:orders|reservations)\/<id>\/refund-request$/,
    today: 403,
    newServer: 404,
    reason: 'The owner is checked before anything else, and someone else\'s record is always "not found".',
  },
  {
    request: /^admin GET \/api\/admin\/users\/<id>\/profile$/,
    today: 200,
    newServer: 200,
    reason: 'The page of a customer has the facts of today under the names of the new modules, such as `holds`.',
  },
  {
    request: /^admin GET \/api\/admin\/agent\/settings$/,
    today: 200,
    newServer: 200,
    reason: 'The shopping assistant has two settings of its own: its memory and its limit of a day.',
  },
  {
    request: /^customer GET \/api\/recommendations$/,
    today: 200,
    newServer: 200,
    reason:
      'What a customer bought or liked counts for the model, in whatever condition and also when it is sold out, ' +
      'and the price they usually pay is a proper median. What a guest sees is the same as today.',
  },
  {
    request: /^\w+ POST \/api\/(?:buyback\/estimate|product-condition-tree\/match)$/,
    today: 200,
    appliesTo: isUsedUnitWithoutModel,
    newServer: 200,
    reason: USED_UNIT_PRICE,
  },
  {
    request: /^\w+ POST \/api\/(?:buyback|pawn)$/,
    today: 201,
    appliesTo: isUsedUnitWithoutModel,
    newServer: 201,
    reason: USED_UNIT_PRICE,
  },
  {
    request: /^admin POST \/api\/admin\/commerce\/access\/<id>$/,
    newServer: 200,
    reason: 'The answer is the changed account, not the whole list again.',
  },
  {
    request: /^customer (?:GET \/api\/coupons\/KHONGCO\/validate|POST \/api\/checkout\/sessions$)/,
    today: 400,
    appliesTo: isUnknownCode,
    newServer: 404,
    reason: 'A code that does not exist is "not found", like every other record.',
  },
  {
    request: /^customer POST \/api\/reservations\/quote$/,
    today: 409,
    newServer: 400,
    reason: 'More pieces than one hold can have is an invalid request, whatever the stock.',
  },
  {
    request: /^customer POST \/api\/(?:buyback|pawn)\/<id>\/actions$/,
    today: 403,
    newServer: 400,
    reason: 'The actions of staff do not exist on the route of a customer.',
  },
  {
    request: /^customer POST \/api\/pawn\/<id>\/actions$/,
    today: 409,
    appliesTo: isAboutTerms,
    newServer: 400,
    reason: 'Accepting a quote without accepting its terms is an invalid request.',
  },
  {
    request: /^(?:customer|stranger) GET \/api\/(?:reservations|pawn|buyback)\/notifications$/,
    newServer: 200,
    reason: 'Customers have one list of notices for everything.',
  },
  {
    request: /^\w+ GET \/api\/evidence\/<id>$/,
    today: 200,
    newServer: 302,
    reason: 'The file store hands out private files, with an address that works for a few minutes.',
  },
  {
    request: /^guest POST \/api\/agent\/v1\/promotions\/coupons$/,
    today: 422,
    newServer: 'any',
    reason: 'More than one product is too cheap for the code; which one is named first is chance.',
  },
  {
    request: /^staff GET \/api\/admin\/shipping\/shipments\/<id>\/carrier-label$/,
    newServer: 404,
    reason: 'Staff may print the labels of a batch, so they may print the one of a parcel. The parcel does not exist.',
  },
  {
    request: /^\w+ GET \/api\/admin\/orders\/direct-sale\/products$/,
    today: 200,
    newServer: 200,
    reason: 'Staff pick the goods of a sale from the list of products.',
  },
  {
    request: /^\w+ GET \/api\/admin\/orders\/direct-sale\/customers$/,
    today: 200,
    newServer: 400,
    reason: 'A search for customers names what it looks for.',
  },
  {
    request: /^guest POST \/api\/auth\/step-up$/,
    newServer: 400,
    reason: 'A request without a password is invalid, whoever sends it.',
  },
  {
    request: /^(?:customer|stranger) POST \/api\/reviews$/,
    today: 403,
    newServer: 409,
    reason: 'A product the customer did not receive, or reviewed already: the state refuses, not a missing right.',
  },
  {
    request: /^\w+ POST \/api\/checkout\/sessions\/<id>\/plan$/,
    newServer: 404,
    reason:
      'The customer chooses between a deposit and the whole price before the QR is opened, so nothing changes it.',
  },
  {
    request: /^\w+ POST \/api\/admin\/(?:marketing\/drafts|reservations)\/<id>\/999999999$/,
    newServer: 404,
    reason: 'Every action has a route of its own; one that does not exist is "not found".',
  },
  {
    request:
      /^\w+ GET \/api\/(?:shipping\/(?:(?:districts|communes)2?(?:\?\w+Code=\d+)?|geocode)|products\?per_page=100000|products\?page=-1&per_page=abc)$/,
    today: 200,
    newServer: 400,
    reason:
      'A request that does not say what it wants, or asks for too much, is invalid; today it gets nothing, or less.',
  },
  {
    request: /^\w+ GET \/api\/shipping\/provinces2$/,
    newServer: 200,
    reason: 'One list of provinces for both kinds of address; their codes have no letter in front.',
  },
  {
    request: /^\w+ GET \/api\/promotions\/hub$/,
    newServer: 200,
    reason: 'Offers of one rank are in the order of their ids, and a claimed code is in the list of saved ones.',
  },
  {
    request: /^admin GET \/api\/admin\/commerce\/money-operations\/source$/,
    today: 400,
    newServer: 404,
    reason: 'The order is in the path, so a request without one asks for an order that does not exist.',
  },
  {
    request: /^guest GET \/api\/(?:reservations|pawn|buyback)\/notifications$/,
    newServer: 401,
    reason: 'Notices belong to somebody who is signed in; today a visitor gets an empty list.',
  },
  {
    // Some shorter lists of other scenarios are compared.
    request: /^customer GET \/api\/notifications$/,
    appliesTo: (response) => isObject(response) && Number(response.count) > PAGE,
    newServer: 200,
    reason: 'The list holds the notices of loans and holds too, so its first page is another one.',
  },
  {
    request: /^\w+ GET \/api\/admin\/pricing\/alerts$/,
    today: 200,
    newServer: 200,
    reason: 'An alert names its goods and the recipient, says a reason in Vietnamese and lists where it was sent.',
  },
  {
    request: /^admin GET \/api\/admin\/pricing\/reconciliation$/,
    newServer: 200,
    reason:
      'It also shows money that payOS confirmed and that belongs to no order, such as a transfer that is too low.',
  },
  {
    request: /^admin GET \/api\/admin\/marketing\/options$/,
    newServer: 200,
    reason: 'Accounts without keys are off in production; they are simulated only in development.',
  },
  {
    request: /^admin GET \/api\/admin\/dashboard\/distributions$/,
    newServer: 200,
    reason: 'The largest group comes first; today the groups come in any order.',
  },
];
