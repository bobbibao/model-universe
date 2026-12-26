import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { IMarketingPost } from '../../../domain/posts/marketing-post.js';
import type { IPostTotals } from './facebook-page.interface.js';

export type PostChanges = Partial<Pick<IMarketingPost, 'status' | 'externalId' | 'publishedAt'>> & {
  readonly removedAt?: Date;
};

export interface IPostRepository {
  add(post: IMarketingPost, transaction: ITransaction): Promise<void>;
  lock(ref: string, transaction: ITransaction): Promise<IMarketingPost | null>;
  update(ref: string, changes: PostChanges, transaction: ITransaction): Promise<void>;
  /** One Facebook refused. */
  remove(ref: string, transaction: ITransaction): Promise<void>;
  /** Of which nobody heard since then may be up: they become `unconfirmed`. */
  giveUpPublishing(before: Date): Promise<void>;
  /** Facebook put up what was planned until now. Answers how many. */
  markDuePublished(now: Date): Promise<number>;
  listPublished(after: Date): Promise<IMarketingPost[]>;
  /** What the totals grew by since the days before; the numbers of today are replaced. */
  saveTotals(ref: string, today: string, totals: IPostTotals): Promise<void>;
}

export const POST_REPOSITORY = Symbol('POST_REPOSITORY');
