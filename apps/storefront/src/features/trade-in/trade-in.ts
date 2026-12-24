import type { paths } from '@mu/api-client';
import type { IEvidence } from '@/features/requests/evidence';
import type { AnswerOf } from '@/lib/api-answer';

export type Buyback = AnswerOf<'/api/v1/buyback/{requestId}'>;
export type BuybackSummary = AnswerOf<'/api/v1/buyback'>[number];
export type Pawn = AnswerOf<'/api/v1/pawn/{contractId}'>;
export type PawnSummary = AnswerOf<'/api/v1/pawn'>[number];
export type ConditionNode = AnswerOf<'/api/v1/condition-nodes'>[number];
type SubmittedUnit = paths['/api/v1/pawn']['post']['requestBody']['content']['application/json'];
type UnitEstimateRequest = paths['/api/v1/buyback/estimate']['post']['requestBody']['content']['application/json'];

/** Sell a unit to the shop, take a product of the shop for it, or borrow money on it. */
export type TradeInService = 'sell' | 'trade' | 'pawn';
export type ItemType = 'new' | 'preowned';

/** Photos of a unit before the shop looks at it. */
export const MIN_PHOTOS = 3;
export const NAME_MAX = 255;
export const NOTE_MAX = 1000;
const ISSUE_MAX = 500;

/** A model of the catalog, or one of its products while nobody grouped the conditions of the model. */
export interface IUnitModel {
  readonly familyId: number | null;
  readonly productId: number | null;
  readonly name: string;
  readonly modelCode: string | null;
  readonly imageUrl: string | null;
}

/** What the customer takes home in a trade. */
interface IWantedItem {
  readonly id: number;
  readonly name: string;
  readonly imageUrl: string;
  readonly memberPriceVnd: number;
}

export interface IUnitDraft {
  readonly key: string;
  /** `null`: the customer names a model the shop does not know. */
  readonly model: IUnitModel | null;
  readonly name: string;
  readonly itemType: ItemType;
  readonly conditionIds: readonly number[];
  readonly note: string;
  readonly files: readonly IEvidence[];
  readonly item: IWantedItem | null;
}

export const newDraft = (key: string, model: IUnitModel | null, name = ''): IUnitDraft => ({
  ...{ key, model, name: model?.name ?? name, itemType: 'new', conditionIds: [], note: '', files: [], item: null },
});

export const photosOf = ({ files }: Pick<IUnitDraft, 'files'>): number =>
  files.filter(({ mimeType }) => mimeType.startsWith('image/')).length;

/** What identifies the unit for its price. */
export const unitOf = ({ model, itemType, conditionIds, note }: IUnitDraft) => ({
  ...(model?.familyId ? { modelFamilyId: model.familyId } : {}),
  ...(model?.productId && !model.familyId ? { referenceProductId: model.productId } : {}),
  ...{ referenceCondition: itemType, itemTypeKey: itemType, conditionNodeIds: [...conditionIds] },
  ...(note.trim() === '' ? {} : { otherCondition: note.trim() }),
});

/** What the customer writes about a unit is an issue staff price themselves. */
export const issuesOf = ({ note }: IUnitDraft): NonNullable<UnitEstimateRequest['declaredIssues']> =>
  note.trim() === '' ? [] : [{ type: 'other', quantity: 1, description: note.trim().slice(0, ISSUE_MAX) }];

/** The words staff read about a unit. */
export interface IUnitWords {
  readonly version: string;
  readonly box: string;
  readonly accessories: string;
  readonly noDefects: string;
  readonly history: string;
}

export const submittedUnitOf = (
  draft: IUnitDraft,
  words: IUnitWords,
  conditionLabels: readonly string[],
): SubmittedUnit => ({
  ...unitOf(draft),
  asset: {
    name: draft.name.trim(),
    modelCode: draft.model?.modelCode ?? draft.name.trim(),
    version: words.version,
    assemblyState: draft.itemType === 'new' ? 'unassembled' : 'assembled',
    boxCondition: words.box,
    accessories: words.accessories,
    defects: [...conditionLabels, draft.note.trim()].filter(Boolean).join('; ') || words.noDefects,
    repairHistory: words.history,
  },
  evidenceIds: draft.files.map(({ id }) => id),
});

/** Everything the server asks for; a trade also needs the product to take. */
export const isComplete = (draft: IUnitDraft, service: TradeInService): boolean =>
  draft.name.trim() !== '' && photosOf(draft) >= MIN_PHOTOS && (service !== 'trade' || draft.item !== null);

export const isTrade = ({ tradeProductId }: BuybackSummary): boolean => tradeProductId !== null;

/** Emails and notices of the shop link to a request like this. */
export const requestPath = (service: TradeInService, id: number): string => `/services/${service}?yeucau=${String(id)}`;

export type DifferenceSide = 'customerPays' | 'shopPays' | 'even';

/** Who owes the difference of a trade; positive: the customer. */
export const sideOf = (differenceVnd: number): DifferenceSide => {
  if (differenceVnd === 0) return 'even';
  return differenceVnd > 0 ? 'customerPays' : 'shopPays';
};

const BUYBACK_CANCELLABLE: ReadonlySet<BuybackSummary['status']> = new Set([
  'submitted',
  'need_more_evidence',
  'quoted',
  'awaiting_item',
  'inspecting',
]);
export const canCancelBuyback = ({ status }: BuybackSummary): boolean => BUYBACK_CANCELLABLE.has(status);

/** The photos the shop asked for: for the request itself, or to decide about its condition. */
export const needsEvidence = ({
  status,
  conditionCaseStatus,
}: Pick<BuybackSummary, 'conditionCaseStatus'> & { readonly status: string }): boolean =>
  status === 'need_more_evidence' || conditionCaseStatus === 'needs_evidence';

const PAWN_CANCELLABLE: ReadonlySet<PawnSummary['status']> = new Set([
  'submitted',
  'quoted',
  'accepted',
  'contract_confirmed',
]);
export const canCancelPawn = ({ status, custodyAt, disbursedAt }: PawnSummary): boolean =>
  custodyAt === null && disbursedAt === null && PAWN_CANCELLABLE.has(status);

export const isPawnRunning = ({ status }: PawnSummary): boolean =>
  status === 'active' || status === 'DUE_GRACE' || status === 'OVERDUE_REVIEW';
