import { Injectable } from '@nestjs/common';
import { col, fn, Op } from 'sequelize';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { IPostTotals } from '../../../application/posts/ports/facebook-page.interface.js';
import type { IPostRepository, PostChanges } from '../../../application/posts/ports/post.repository.interface.js';
import type { IMarketingPost } from '../../../domain/posts/marketing-post.js';
import { MarketingPostModel } from './marketing-post.model.js';
import { PostMetricDailyModel } from './post-metric-daily.model.js';

const TOTALS = ['impressions', 'reach', 'engagements', 'clicks'] as const;

const toPost = (row: MarketingPostModel): IMarketingPost => ({
  ref: row.ref,
  campaignRef: row.campaignRef,
  message: row.message,
  link: row.link,
  imageUrl: row.imageUrl,
  status: row.status,
  scheduledAt: row.scheduledAt,
  publishedAt: row.publishedAt,
  externalId: row.externalId,
  agentActionId: row.agentActionId,
});

@Injectable()
export class SequelizePostRepository implements IPostRepository {
  async add(post: IMarketingPost, transaction: ITransaction): Promise<void> {
    await MarketingPostModel.create({ ...post }, { transaction: toSequelizeTransaction(transaction) });
  }

  async lock(ref: string, transaction: ITransaction): Promise<IMarketingPost | null> {
    const inTransaction = toSequelizeTransaction(transaction);
    const row = await MarketingPostModel.findOne({
      where: { ref },
      transaction: inTransaction,
      lock: inTransaction.LOCK.UPDATE,
    });
    return row && toPost(row);
  }

  async update(ref: string, changes: PostChanges, transaction: ITransaction): Promise<void> {
    await MarketingPostModel.update(changes, { where: { ref }, transaction: toSequelizeTransaction(transaction) });
  }

  async remove(ref: string, transaction: ITransaction): Promise<void> {
    await MarketingPostModel.destroy({ where: { ref }, transaction: toSequelizeTransaction(transaction) });
  }

  async giveUpPublishing(before: Date): Promise<void> {
    await MarketingPostModel.update(
      { status: 'unconfirmed' },
      { where: { status: 'publishing', createdAt: { [Op.lt]: before } } },
    );
  }

  async markDuePublished(now: Date): Promise<number> {
    const [published] = await MarketingPostModel.update(
      { status: 'published', publishedAt: col('scheduled_at') },
      { where: { status: 'scheduled', scheduledAt: { [Op.lte]: now } } },
    );
    return published;
  }

  async listPublished(after: Date): Promise<IMarketingPost[]> {
    const rows = await MarketingPostModel.findAll({
      where: { status: 'published', externalId: { [Op.ne]: null }, publishedAt: { [Op.gt]: after } },
      order: [['id', 'ASC']],
    });
    return rows.map(toPost);
  }

  async saveTotals(ref: string, today: string, totals: IPostTotals): Promise<void> {
    // PostgreSQL answers a sum as text, and with nothing for a post without earlier days.
    const earlier = (await PostMetricDailyModel.findOne({
      attributes: TOTALS.map((name) => [fn('sum', col(name)), name]),
      where: { postRef: ref, date: { [Op.lt]: today } },
      raw: true,
    })) as Readonly<Record<(typeof TOTALS)[number], string | null>> | null;
    const [impressions, reach, engagements, clicks] = TOTALS.map((name) =>
      Math.max(0, totals[name] - Number(earlier?.[name] ?? 0)),
    );
    const day = { impressions, reach, engagements, clicks };
    const [row, isNew] = await PostMetricDailyModel.findOrCreate({
      where: { postRef: ref, date: today },
      defaults: { ...day, postRef: ref, date: today },
    });
    if (!isNew) await row.update(day);
  }
}
