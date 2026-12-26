import { Inject, Injectable } from '@nestjs/common';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError, UnavailableError } from '#common/domain/errors.js';
import type { IMarketingPost } from '../../../domain/posts/marketing-post.js';
import { notConnected, PlatformError } from '../../../domain/shared/platform.error.js';
import { FACEBOOK_PAGE, type IFacebookPage } from '../ports/facebook-page.interface.js';
import { type IPostRepository, POST_REPOSITORY } from '../ports/post.repository.interface.js';
import { UnsentWithdrawer } from '../../campaigns/services/unsent.withdrawer.js';

/** Puts a post that was just saved on the Page, once. */
@Injectable()
export class PostPublisher {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(POST_REPOSITORY) private readonly posts: IPostRepository,
    @Inject(FACEBOOK_PAGE) private readonly page: IFacebookPage,
    private readonly withdrawer: UnsentWithdrawer,
  ) {}

  /** Before anything is written for a post. */
  assertConnected(): void {
    if (this.page.mode === 'off') throw notConnected('Facebook');
  }

  async publish({ ref, message, link, scheduledAt }: IMarketingPost, imageUrls: readonly string[]): Promise<void> {
    let externalId: string;
    try {
      externalId = await this.page.publish({ message, link, imageUrls, scheduledAt });
    } catch (error) {
      throw await this.giveUp(ref, error);
    }
    await this.unitOfWork.run((transaction) =>
      this.posts.update(
        ref,
        { externalId, ...(scheduledAt ? { status: 'scheduled' } : { status: 'published', publishedAt: new Date() }) },
        transaction,
      ),
    );
  }

  /** Answers with what happened, for the record of the agent. */
  async remove(ref: string): Promise<string> {
    const post = await this.unitOfWork.run((transaction) => this.posts.lock(ref, transaction));
    if (!post) return `post ${ref} no longer exists`;
    if (post.status === 'removed') return `post ${ref} already removed`;
    if (post.status === 'publishing')
      throw new ConflictError('The post is on its way to Facebook. Try again in a minute.', {
        reason: 'POST_NOT_READY',
        isRetryable: true,
      });
    // Facebook first: a post that is only removed here would stay up without anybody knowing.
    if (post.externalId) await this.page.remove(post.externalId);
    await this.unitOfWork.run((transaction) =>
      this.posts.update(ref, { status: 'removed', removedAt: new Date() }, transaction),
    );
    return `post ${ref} deleted from the Page`;
  }

  /** The error for the caller. Only after a refusal can the post be sent again. */
  private async giveUp(ref: string, error: unknown): Promise<unknown> {
    if (error instanceof PlatformError && error.isRefused) {
      await this.withdrawer.withdrawPost(ref);
      return error;
    }
    await this.unitOfWork.run((transaction) => this.posts.update(ref, { status: 'unconfirmed' }, transaction));
    return new UnavailableError('Facebook did not confirm the post. Look at the Page before you send it again.', {
      reason: 'POST_UNCONFIRMED',
      cause: error,
    });
  }
}
