import { Inject, Injectable } from '@nestjs/common';
import type { IPage, IPageRequest } from '#common/application/page.interface.js';
import { businessTime } from '#common/domain/business-day.js';
import { InvalidRequestError, NotFoundError } from '#common/domain/errors.js';
import { ProductsFacade } from '../../catalog/products/index.js';
import type { AddedPriceDto, AddPriceDto, CompetitorPriceDto } from './competitor-price.dto.js';
import { CompetitorPriceModel } from './competitor-price.model.js';
import { CompetitorModel } from './competitor.model.js';
import { CompetitorsService } from './competitors.service.js';
import { priceErrors } from './market.policy.js';
import { readPriceFile } from './price-file.js';
import { type IProductLookup, PRODUCT_LOOKUP } from './product-lookup.interface.js';

const toPrice = (row: CompetitorPriceModel): AddedPriceDto => ({
  id: row.id as number,
  url: row.url,
  isWatched: row.isWatched,
  source: row.source,
  title: row.title,
  priceVnd: row.priceVnd,
  observedAt: row.observedAt.toISOString(),
  confidence: row.confidence,
});

@Injectable()
export class CompetitorPricesService {
  constructor(
    private readonly competitors: CompetitorsService,
    private readonly products: ProductsFacade,
    @Inject(PRODUCT_LOOKUP) private readonly lookup: IProductLookup,
  ) {}

  /** What competitors asked, the latest first, beside our own product. */
  async list(competitorId: number | undefined, { page, perPage }: IPageRequest): Promise<IPage<CompetitorPriceDto>> {
    const { rows, count: total } = await CompetitorPriceModel.findAndCountAll({
      where: competitorId === undefined ? {} : { competitorId },
      order: [
        ['observedAt', 'DESC'],
        ['id', 'DESC'],
      ],
      limit: perPage,
      offset: (page - 1) * perPage,
    });
    const competitors = await CompetitorModel.findAll({ where: { id: rows.map((row) => row.competitorId) } });
    const names = new Map(competitors.map(({ id, name }) => [id as number, name]));
    const products = await this.products.findSaleItems(rows.flatMap(({ ourProductId }) => ourProductId ?? []));
    return {
      items: rows.map((row) => {
        const product = row.ourProductId === null ? undefined : products.get(row.ourProductId);
        return {
          ...toPrice(row),
          competitor: { id: row.competitorId, name: names.get(row.competitorId) ?? '' },
          ourProduct: product
            ? { id: product.id, sku: product.sku, name: product.name, listPriceVnd: product.listPriceVnd }
            : null,
        };
      }),
      page,
      perPage,
      total,
    };
  }

  async add({ competitorId, sku, observedOn, ...price }: AddPriceDto): Promise<AddedPriceDto> {
    const now = new Date();
    const observedAt = observedOn === undefined ? now : businessTime(observedOn, '12:00');
    const [competitor, ids] = await Promise.all([
      this.competitors.find(competitorId),
      this.lookup.findIdsBySku(sku === null ? [] : [sku]),
    ]);
    const ourProductId = sku === null ? undefined : ids.get(sku);
    const details = priceErrors({ ...price, competitor, sku, isKnownSku: ourProductId !== undefined, observedAt }, now);
    if (details.length)
      throw new InvalidRequestError('The price is not valid.', { reason: 'COMPETITOR_PRICE_INVALID', details });
    const row = await CompetitorPriceModel.create({
      ...price,
      competitorId,
      ourProductId: ourProductId ?? null,
      observedAt,
      source: 'manual',
      confidence: 1,
    });
    return toPrice(row);
  }

  /** All rows or none, so that a corrected file can simply be sent again. */
  async import(csv: string): Promise<number> {
    const { rows, errors } = readPriceFile(csv);
    const now = new Date();
    const [competitors, ids] = await Promise.all([
      this.competitors.listByName(),
      this.lookup.findIdsBySku([...new Set(rows.flatMap(({ values }) => values.sku ?? []))]),
    ]);
    const details = [...errors];
    const prices = rows.map(({ number, values: { competitor: name, sku, observed_at, price_vnd, url, title } }) => {
      const competitor = competitors.get(name.toLowerCase()) ?? null;
      const ourProductId = sku === null ? undefined : ids.get(sku);
      const observedAt = observed_at ?? now;
      const problems = priceErrors(
        { competitor, sku, isKnownSku: ourProductId !== undefined, url, observedAt, isWatched: false },
        now,
      );
      details.push(...problems.map(({ path, message }) => ({ path: `${number}.${path}`, message })));
      return {
        competitorId: competitor?.id,
        ourProductId: ourProductId ?? null,
        url,
        title,
        priceVnd: price_vnd,
        observedAt,
        isWatched: false,
        source: 'csv',
        confidence: 1,
      };
    });
    if (details.length)
      throw new InvalidRequestError('Some rows of the file are not valid; none was saved.', {
        reason: 'PRICE_FILE_INVALID',
        details: details.toSorted((a, b) => Number.parseInt(a.path, 10) - Number.parseInt(b.path, 10)),
      });
    await CompetitorPriceModel.bulkCreate(prices);
    return prices.length;
  }

  async remove(id: number): Promise<void> {
    if (!(await CompetitorPriceModel.destroy({ where: { id } }))) throw new NotFoundError('The price was not found.');
  }
}
