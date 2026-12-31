import { evidencePath, type IEvidence, isVideo, type IUploadedFile } from '@/features/requests/utils/evidence';
import { readAccountDraft, removeAccountDraft, writeAccountDraft } from '@/lib/utils/account-draft';
import type { IItemChoice } from './catalog-choices';
import type { ConditionMatch, ItemType, IUnitDraft, IUnitModel, TradeInService } from './trade-in';

export interface IBasketDraft {
  readonly drafts: readonly IUnitDraft[];
  readonly items: readonly IItemChoice[];
  readonly isRequesting: boolean;
}

const basketScope = (service: TradeInService): string => `service-basket:${service}`;
export const basketKeyScope = (service: TradeInService): string => `service-basket-keys:${service}`;

const isRecord = (raw: unknown): raw is Record<string, unknown> =>
  typeof raw === 'object' && raw !== null && !Array.isArray(raw);

const isItemType = (raw: unknown): raw is ItemType => raw === 'new' || raw === 'preowned';

const parseEvidence = (raw: unknown): IUploadedFile | undefined => {
  if (!isRecord(raw)) return undefined;
  if (typeof raw.id !== 'number' || typeof raw.name !== 'string' || typeof raw.mimeType !== 'string') return undefined;
  const { id, name, mimeType } = raw;
  return { id, name, mimeType, previewUrl: isVideo(mimeType) ? null : evidencePath(id) };
};

const parseModel = (raw: unknown): IUnitModel | null | undefined => {
  if (raw === null) return null;
  if (!isRecord(raw)) return undefined;
  const { familyId, productId, name, modelCode, imageUrl } = raw;
  if (
    (familyId !== null && typeof familyId !== 'number') ||
    (productId !== null && typeof productId !== 'number') ||
    typeof name !== 'string' ||
    (modelCode !== null && typeof modelCode !== 'string') ||
    (imageUrl !== null && typeof imageUrl !== 'string')
  ) {
    return undefined;
  }
  return { familyId, productId, name, modelCode, imageUrl };
};

const isNullableNumber = (raw: unknown): raw is number | null => raw === null || typeof raw === 'number';
const isNullableString = (raw: unknown): raw is string | null => raw === null || typeof raw === 'string';

const parseMatch = (raw: unknown): ConditionMatch | null | undefined => {
  if (raw === undefined || raw === null) return raw;
  if (!isRecord(raw)) return undefined;
  const {
    approvedAt,
    capturedAt,
    conditionNodeIds,
    itemTypeKey,
    labels,
    modelFamilyId,
    otherCondition,
    productId,
    salePriceVnd,
  } = raw;
  if (
    !isNullableString(approvedAt) ||
    typeof capturedAt !== 'string' ||
    !Array.isArray(conditionNodeIds) ||
    !isItemType(itemTypeKey) ||
    !Array.isArray(labels) ||
    !isNullableNumber(modelFamilyId) ||
    typeof otherCondition !== 'string' ||
    !isNullableNumber(productId) ||
    !isNullableNumber(salePriceVnd)
  ) {
    return undefined;
  }
  return {
    approvedAt,
    capturedAt,
    conditionNodeIds: conditionNodeIds.filter((id): id is number => typeof id === 'number'),
    itemTypeKey,
    labels: labels.filter((label): label is string => typeof label === 'string'),
    modelFamilyId,
    otherCondition,
    productId,
    salePriceVnd,
  };
};

const parseUnitDraft = (raw: unknown): IUnitDraft | undefined => {
  if (!isRecord(raw)) return undefined;
  if (typeof raw.key !== 'string' || typeof raw.name !== 'string' || typeof raw.note !== 'string') return undefined;
  if (!isItemType(raw.itemType) || !Array.isArray(raw.conditionIds) || !Array.isArray(raw.files)) return undefined;
  const model = parseModel(raw.model);
  if (model === undefined) return undefined;
  const conditionIds = raw.conditionIds.filter((id): id is number => typeof id === 'number');
  const files = raw.files.map(parseEvidence).filter((file): file is IUploadedFile => file !== undefined);
  return {
    key: raw.key,
    model,
    name: raw.name,
    itemType: raw.itemType,
    conditionIds,
    note: raw.note,
    files,
    match: parseMatch(raw.match),
  };
};

const parseItemChoice = (raw: unknown): IItemChoice | undefined => {
  if (!isRecord(raw)) return undefined;
  const { id, name, imageUrl, condition, hint, memberPriceVnd, price } = raw;
  if (
    typeof id !== 'number' ||
    typeof name !== 'string' ||
    typeof imageUrl !== 'string' ||
    typeof condition !== 'string' ||
    typeof hint !== 'string' ||
    typeof memberPriceVnd !== 'number'
  ) {
    return undefined;
  }
  return {
    id,
    name,
    imageUrl,
    condition,
    hint,
    memberPriceVnd,
    ...(typeof price === 'string' ? { price } : {}),
  };
};

const parseBasket = (raw: unknown): IBasketDraft | undefined => {
  if (!isRecord(raw) || !Array.isArray(raw.drafts) || !Array.isArray(raw.items)) return undefined;
  const drafts = raw.drafts.map(parseUnitDraft).filter((draft): draft is IUnitDraft => draft !== undefined);
  const items = raw.items.map(parseItemChoice).filter((item): item is IItemChoice => item !== undefined);
  if (drafts.length === 0 && items.length === 0) return undefined;
  return { drafts, items, isRequesting: raw.isRequesting === true };
};

const evidenceOf = ({ id, name, mimeType }: IUploadedFile): IEvidence => ({ id, name, mimeType });

export const readBasketDraft = (accountId: number, service: TradeInService): IBasketDraft | undefined =>
  readAccountDraft(accountId, basketScope(service), parseBasket);

export const hasBasketDraft = (accountId: number, service: TradeInService): boolean =>
  readBasketDraft(accountId, service) !== undefined;

export const writeBasketDraft = (accountId: number, service: TradeInService, basket: IBasketDraft): void => {
  // Store only server upload references, never blob URLs or photo bytes.
  writeAccountDraft(accountId, basketScope(service), {
    drafts: basket.drafts.map(({ key, model, name, itemType, conditionIds, note, files, match }) => ({
      key,
      model,
      name,
      itemType,
      conditionIds,
      note,
      files: files.map(evidenceOf),
      ...(match === undefined ? {} : { match }),
    })),
    items: basket.items,
    isRequesting: basket.isRequesting,
  });
};

export const removeBasketDraft = (accountId: number, service: TradeInService): void => {
  removeAccountDraft(accountId, basketScope(service));
};

export const removeBasketKeys = (accountId: number, service: TradeInService): void => {
  removeAccountDraft(accountId, basketKeyScope(service));
};

/** Keeps new row keys unique after restoring drafts with existing `row-<n>` keys. */
export const nextDraftCount = (drafts: readonly IUnitDraft[]): number =>
  drafts.reduce((max, { key }) => {
    const number = Number(/^row-(\d+)$/.exec(key)?.[1] ?? 0);
    return Number.isFinite(number) ? Math.max(max, number) : max;
  }, 0);
