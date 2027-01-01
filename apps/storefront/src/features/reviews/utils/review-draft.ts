import type { IEvidence } from '@/features/requests/utils/evidence';
import { readAccountDraft, removeAccountDraft, writeAccountDraft } from '@/lib/utils/account-draft';
import { STARS, type Stars } from './review';

export interface IReviewDraft {
  readonly rating: Stars;
  readonly tags: readonly string[];
  readonly title: string;
  readonly content: string;
  readonly files: readonly IEvidence[];
}

const scopeOf = (productId: number): string => `review:${String(productId)}`;

const isRecord = (raw: unknown): raw is Record<string, unknown> =>
  typeof raw === 'object' && raw !== null && !Array.isArray(raw);

const isStars = (raw: unknown): raw is Stars => typeof raw === 'number' && (STARS as readonly number[]).includes(raw);

const parseEvidence = (raw: unknown): IEvidence | undefined => {
  if (!isRecord(raw)) return undefined;
  if (typeof raw.id !== 'number' || typeof raw.name !== 'string' || typeof raw.mimeType !== 'string') return undefined;
  return { id: raw.id, name: raw.name, mimeType: raw.mimeType };
};

const parseReviewDraft = (raw: unknown): IReviewDraft | undefined => {
  if (!isRecord(raw)) return undefined;
  if (!isStars(raw.rating) || typeof raw.title !== 'string' || typeof raw.content !== 'string') return undefined;
  if (!Array.isArray(raw.tags) || !Array.isArray(raw.files)) return undefined;
  const tags = raw.tags.filter((tag): tag is string => typeof tag === 'string');
  const files = raw.files.map(parseEvidence).filter((file): file is IEvidence => file !== undefined);
  return { rating: raw.rating, tags, title: raw.title, content: raw.content, files };
};

export const readReviewDraft = (accountId: number, productId: number): IReviewDraft | undefined =>
  readAccountDraft(accountId, scopeOf(productId), parseReviewDraft);

export const hasReviewDraft = (accountId: number, productId: number): boolean =>
  readReviewDraft(accountId, productId) !== undefined;

export const writeReviewDraft = (accountId: number, productId: number, draft: IReviewDraft): void => {
  // Store only server upload references, never photo bytes or blob URLs.
  writeAccountDraft(accountId, scopeOf(productId), {
    rating: draft.rating,
    tags: draft.tags,
    title: draft.title,
    content: draft.content,
    files: draft.files.map(({ id, name, mimeType }) => ({ id, name, mimeType })),
  });
};

export const removeReviewDraft = (accountId: number, productId: number): void => {
  removeAccountDraft(accountId, scopeOf(productId));
};
