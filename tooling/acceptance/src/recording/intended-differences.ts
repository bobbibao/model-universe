import { businessAnswer } from './business-answer.ts';
import { isObject } from './is-object.ts';

interface IIntendedDifference {
  /** As the recording writes it: visitor, method and path. */
  readonly request: RegExp;
  /** The status today's shop answers with. */
  readonly today: number;
  /** Which of these answers of today's shop are meant; without it, all of them. */
  readonly appliesTo?: (response: unknown) => boolean;
  /** The status the new server owes instead; what a success then holds is for the tests of its module to prove. */
  readonly newServer: number;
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

/** Every answer that is meant to differ from today's shop. Anything else that differs is a finding. */
export const INTENDED_DIFFERENCES: readonly IIntendedDifference[] = [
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
    request: /^(?:customer|stranger) POST \/api\/(?:orders|reservations)\/<id>\/refund-request$/,
    today: 403,
    newServer: 404,
    reason: 'The owner is checked before anything else, and someone else\'s record is always "not found".',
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
];
