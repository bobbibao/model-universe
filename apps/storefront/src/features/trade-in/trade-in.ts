import type { paths } from '@mu/api-client';
import { buybackPriceVnd } from '@mu/domain';
import { isVideo, type IUploadedFile } from '@/features/requests/evidence';
import type { AnswerOf, PostAnswerOf } from '@/lib/api-answer';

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

export type ConditionMatch = PostAnswerOf<'/api/v1/condition-cases/match'>;

export interface IUnitDraft {
  readonly key: string;
  /** `null`: the customer names a model the shop does not know. */
  readonly model: IUnitModel | null;
  readonly name: string;
  readonly itemType: ItemType;
  readonly conditionIds: readonly number[];
  readonly note: string;
  readonly files: readonly IUploadedFile[];
  /** What the shop knows about these conditions; `undefined` while it is asked, `null` when it did not answer. */
  readonly match: ConditionMatch | null | undefined;
}

const videosOrPhotos = ({ files }: Pick<IUnitDraft, 'files'>, isVideoWanted: boolean) =>
  files.filter(({ mimeType }) => isVideo(mimeType) === isVideoWanted);
export const photosOf = (draft: Pick<IUnitDraft, 'files'>): number => videosOrPhotos(draft, false).length;
export const hasVideo = (draft: Pick<IUnitDraft, 'files'>): boolean => videosOrPhotos(draft, true).length > 0;

/** What identifies the unit for its price. */
export const unitOf = ({
  model,
  itemType,
  conditionIds,
  note,
}: Pick<IUnitDraft, 'model' | 'itemType' | 'conditionIds' | 'note'>) => ({
  ...(model?.familyId ? { modelFamilyId: model.familyId } : {}),
  ...(model?.productId && !model.familyId ? { referenceProductId: model.productId } : {}),
  ...{ referenceCondition: itemType, itemTypeKey: itemType, conditionNodeIds: [...conditionIds] },
  ...(note.trim() === '' ? {} : { otherCondition: note.trim() }),
});

/** What the customer writes about a unit is an issue staff price themselves. */
export const issuesOf = ({ note }: IUnitDraft): NonNullable<UnitEstimateRequest['declaredIssues']> =>
  note.trim() === '' ? [] : [{ type: 'other', quantity: 1, description: note.trim().slice(0, ISSUE_MAX) }];

/** Below this selling price the shop keeps nothing, so staff price the unit. */
const MIN_SELLING_PRICE_VND = 100_000;

/** What the shop pays for, or lends on, a unit it sells for this; `null`: staff say it. */
export const offerFor = (service: TradeInService, sellingPriceVnd: number): number | null => {
  if (service === 'pawn') return Math.ceil(sellingPriceVnd / 2);
  const paidVnd = buybackPriceVnd(sellingPriceVnd);
  return sellingPriceVnd > MIN_SELLING_PRICE_VND && paidVnd > 0 ? paidVnd : null;
};

/** `null`: the shop prices the unit after it saw it. */
export const expectedPriceOf = (service: TradeInService, { match }: IUnitDraft): number | null =>
  match?.approvedAt && match.salePriceVnd ? offerFor(service, match.salePriceVnd) : null;

/** The words staff read about a unit. */
export interface IUnitWords {
  readonly version: string;
  readonly box: string;
  readonly accessories: string;
  readonly noDefects: string;
  readonly history: string;
}

export const submittedUnitOf = (draft: IUnitDraft, words: IUnitWords): SubmittedUnit => ({
  ...unitOf(draft),
  asset: {
    name: draft.name.trim(),
    modelCode: draft.model?.modelCode ?? draft.name.trim(),
    version: words.version,
    assemblyState: draft.itemType === 'new' ? 'unassembled' : 'assembled',
    boxCondition: words.box,
    accessories: words.accessories,
    defects: [...(draft.match?.labels ?? []), draft.note.trim()].filter(Boolean).join('; ') || words.noDefects,
    repairHistory: words.history,
  },
  evidenceIds: draft.files.map(({ id }) => id),
});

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

/** What a request tells about a unit besides its name, in the order staff read it. */
export const ASSET_FACTS = [
  ...(['modelCode', 'version', 'assemblyState', 'boxCondition'] as const),
  ...(['accessories', 'defects', 'repairHistory'] as const),
] as const;
