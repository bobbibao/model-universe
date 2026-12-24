import { answerOf, visitorApi } from '@/lib/visitor-api';
import { type IUnitDraft, issuesOf, type TradeInService, unitOf } from './trade-in';

export interface IPriceQuestion {
  readonly service: TradeInService;
  readonly unit: ReturnType<typeof unitOf>;
  readonly declaredIssues: ReturnType<typeof issuesOf>;
}

export const priceQuestionOf = (service: TradeInService, draft: IUnitDraft): IPriceQuestion => ({
  service,
  unit: unitOf(draft),
  declaredIssues: issuesOf(draft),
});

const buybackVnd = async ({ unit, declaredIssues }: IPriceQuestion): Promise<number | null> => {
  const { estimate } = await answerOf(
    visitorApi().POST('/api/v1/buyback/estimate', { body: { ...unit, declaredIssues } }),
  );
  return estimate.manualReview === null ? estimate.estimateVnd : null;
};

const pawnVnd = async ({ unit }: IPriceQuestion): Promise<number | null> => {
  const { productId, approvedAt } = await answerOf(visitorApi().POST('/api/v1/condition-cases/match', { body: unit }));
  if (productId === null || approvedAt === null) return null;
  const { pawn, conditions } = await answerOf(
    visitorApi().GET('/api/v1/valuation/{productId}', { params: { path: { productId } } }),
  );
  // Without the conditions of its model a unit is only like this product.
  const quote = unit.modelFamilyId === undefined ? conditions[unit.itemTypeKey].pawn : pawn;
  return quote.manualReview === null ? quote.amountVnd : null;
};

/** What the shop expects to pay for each unit; `null`: the shop prices it after it saw the photos. */
export const askPrices = (questions: readonly IPriceQuestion[]): Promise<readonly (number | null)[]> =>
  Promise.all(
    questions.map((question) => (question.service === 'pawn' ? pawnVnd : buybackVnd)(question).catch(() => null)),
  );
