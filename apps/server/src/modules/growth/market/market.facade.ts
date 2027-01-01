import { Injectable } from '@nestjs/common';
import type { Transaction } from 'sequelize';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { InvalidRequestError } from '#common/domain/errors.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import { CompetitorCampaignModel } from './models/competitor-campaign.model.js';
import { CompetitorPriceModel } from './models/competitor-price.model.js';
import type { CompetitorDto } from './dto/competitor.dto.js';
import { CompetitorsService } from './services/competitors.service.js';
import { MarketSourceModel } from './models/market-source.model.js';
import type { IFieldError, PriceSource } from './policies/market.policy.js';
import type { MarketObservationsDto } from './dto/observations.dto.js';
import { TrendPointModel } from './models/trend-point.model.js';
import { ProductsFacade } from '../../catalog/products/index.js';

/** Trends know nothing about prices. */
const PRICE_SOURCE_OF: Record<MarketObservationsDto['source'], PriceSource | null> = {
  trends: null,
  competitor_sites: 'scraper',
  fixture: 'fixture',
};

/** What other modules may ask of market. */
@Injectable()
export class MarketFacade {
  constructor(
    private readonly competitors: CompetitorsService,
    private readonly products: ProductsFacade,
  ) {}

  /**
   * Keeps what a collector of the agent read, all or nothing, and how its run went. Whoever calls it applies a report
   * once per Idempotency-Key. Answers with one line for the record of the agent.
   */
  async recordObservations(report: MarketObservationsDto, unitOfWork: ITransaction): Promise<string> {
    const transaction = toSequelizeTransaction(unitOfWork);
    const { source, status, trends, competitor_prices: prices, competitor_campaigns: campaigns } = report;
    const priceSource = PRICE_SOURCE_OF[source];
    const competitors = await this.competitors.listByName(transaction);
    const products = await this.products.findNamesBySku(
      [...new Set(prices.flatMap(({ sku }) => sku ?? []))],
      transaction,
    );
    const details = this.referenceErrors(report, competitors, products);
    if (prices.length && !priceSource)
      details.push({ path: 'competitor_prices', message: `The collector ${source} cannot report prices.` });
    if (details.length) throw new InvalidRequestError('The report of the collector is not valid.', { details });

    await this.saveTrends(report, transaction);
    await CompetitorPriceModel.bulkCreate(
      prices.map((price) => ({
        competitorId: competitors.get(price.competitor.toLowerCase())?.id,
        ourProductId: price.sku === null ? null : products.get(price.sku)?.id,
        url: price.url,
        // The collector goes on reading the pages it was asked to watch.
        isWatched: priceSource === 'scraper',
        source: priceSource,
        title: price.title,
        priceVnd: price.price_vnd,
        observedAt: price.observed_at ?? report.observed_at,
        confidence: price.confidence,
      })),
      { transaction },
    );
    await CompetitorCampaignModel.bulkCreate(
      campaigns.map((campaign) => ({
        competitorId: competitors.get(campaign.competitor.toLowerCase())?.id,
        title: campaign.title,
        category: campaign.category,
        discountPercent: campaign.discount_pct ?? null,
        startsAt: campaign.starts_at ?? null,
        endsAt: campaign.ends_at ?? null,
        url: campaign.url ?? null,
        source: priceSource ?? 'fixture',
        observedAt: report.observed_at,
      })),
      { transaction },
    );
    const lastRunAt = new Date();
    await MarketSourceModel.upsert(
      {
        name: source,
        status,
        detail: report.detail,
        lastRunAt,
        ...(status === 'ok' && { lastSuccessAt: lastRunAt }),
      },
      { transaction },
    );
    return `${source} (${status}): ${trends.length} trend points, ${prices.length} prices, ${campaigns.length} campaigns`;
  }

  private referenceErrors(
    { competitor_prices: prices, competitor_campaigns: campaigns }: MarketObservationsDto,
    competitors: ReadonlyMap<string, CompetitorDto>,
    products: ReadonlyMap<string, unknown>,
  ): IFieldError[] {
    const unknownCompetitors = (list: string, items: readonly { readonly competitor: string }[]) =>
      items.flatMap(({ competitor }, index) =>
        competitors.has(competitor.toLowerCase())
          ? []
          : { path: `${list}.${index}.competitor`, message: 'This competitor is unknown.' },
      );
    return [
      ...unknownCompetitors('competitor_prices', prices),
      ...prices.flatMap(({ sku }, index) =>
        sku === null || products.has(sku)
          ? []
          : { path: `competitor_prices.${index}.sku`, message: `We have no product ${sku}.` },
      ),
      ...unknownCompetitors('competitor_campaigns', campaigns),
    ];
  }

  /** A day of a word that is reported again replaces what was known. */
  private async saveTrends({ source, trends }: MarketObservationsDto, transaction: Transaction): Promise<void> {
    // One statement may touch a row once: of the same day twice in a report, the last one counts.
    const points = new Map(trends.map((point) => [`${point.geo} ${point.date} ${point.keyword}`, point]));
    await TrendPointModel.bulkCreate(
      [...points.values()].map((point) => ({ ...point, source })),
      {
        transaction,
        conflictAttributes: ['keyword', 'geo', 'date'],
        updateOnDuplicate: ['interest', 'source', 'updatedAt'],
      },
    );
  }
}
