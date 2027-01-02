import { Injectable } from '@nestjs/common';
import { NotFoundError } from '#common/domain/errors.js';
import { IdentityFacade } from '../../../customers/identity/index.js';
import { AuditFacade } from '../../../operations/audit/index.js';
import { OrdersFacade } from '../../../sales/orders/index.js';
import { StockFacade } from '../../inventory/index.js';
import { PricingFacade } from '../../pricing/index.js';
import { PartProductsFacade } from '../../products/index.js';
import type { ListPartsDto, PartHistoryDto, PartPageDto } from '../dto/part-list.dto.js';
import type { PartDto } from '../dto/part.dto.js';
import { withBelow } from '../policies/category-tree.policy.js';
import { expectedProfit } from '../policies/part-price.policy.js';
import { shownStatusOf } from '../policies/part-status.policy.js';
import { PartSearchRepository } from '../repositories/part-search.repository.js';
import { PartCategoriesService } from './part-categories.service.js';
import { PartConditionsService } from './part-conditions.service.js';
import { PartModelsService } from './part-models.service.js';
import type { IPartUser } from '../policies/part-rights.policy.js';
import { type IPartRecord, PartRecords } from './part.records.js';

type Changes = PartHistoryDto['items'][number]['changes'];

/** 0 is a cost nobody entered. */
const costOf = ({ importPriceVnd }: IPartRecord['product']): number | null => importPriceVnd || null;

/** The parts as the people of the shop see them. */
@Injectable()
export class PartsService {
  constructor(
    private readonly search: PartSearchRepository,
    private readonly records: PartRecords,
    private readonly products: PartProductsFacade,
    private readonly categories: PartCategoriesService,
    private readonly conditions: PartConditionsService,
    private readonly models: PartModelsService,
    private readonly pricing: PricingFacade,
    private readonly stock: StockFacade,
    private readonly orders: OrdersFacade,
    private readonly audit: AuditFacade,
    private readonly identity: IdentityFacade,
  ) {}

  async list({ page, perPage, sort, ...asked }: ListPartsDto, user: IPartUser): Promise<PartPageDto> {
    const [categories, conditions] = await Promise.all([this.categories.list(), this.conditions.list()]);
    const filter = {
      ...{ search: asked.q, modelIds: asked.modelId, conditionIds: asked.conditionId, statuses: asked.status },
      ...{ minPriceVnd: asked.minPriceVnd, maxPriceVnd: asked.maxPriceVnd, isInStock: asked.isInStock },
      categoryIds: [...withBelow(categories, asked.categoryId)],
    };
    const found = await this.search.list(filter, { page, perPage }, { audience: 'staff', sort });
    const records = await this.records.find(found.items);
    const [models, prices] = await Promise.all([
      this.models.byId(records.flatMap(({ sheet }) => sheet.compatibility.map(({ modelId }) => modelId))),
      this.salePrices(records),
    ]);
    const items = records.map(({ id, sheet, product, updatedAt }) => ({
      ...{ id, slug: product.slug, sku: sheet.sku, name: sheet.name, imageUrl: sheet.imageUrl },
      categoryName: categories.find((category) => category.id === sheet.categoryId)?.name ?? '',
      modelNames: sheet.compatibility.flatMap(({ modelId }) => models.get(modelId)?.name ?? []),
      conditionName: conditions.find((condition) => condition.id === sheet.conditionId)?.name ?? '',
      ...{ listPriceVnd: sheet.listPriceVnd, salePriceVnd: prices.get(id) ?? sheet.listPriceVnd },
      ...{ stock: product.stock, costVnd: user.maySeeCosts ? costOf(product) : null },
      ...{ status: shownStatusOf(sheet.status, product.stock), updatedAt: updatedAt.toISOString() },
    }));
    return { items, page, perPage, total: found.total };
  }

  async get(id: number, user: IPartUser): Promise<PartDto> {
    const [record] = await this.records.find([id]);
    if (!record) throw new NotFoundError('The part was not found.');
    const { sheet, product, version, createdByUserId, createdAt, updatedAt } = record;
    const [models, prices, isSkuFixed, toShip, reserved, names] = await Promise.all([
      this.models.byId(sheet.compatibility.map(({ modelId }) => modelId)),
      this.salePrices([record]),
      this.products.hasHistory(id),
      this.orders.unitsToShip([id]),
      this.stock.heldUnits([id]),
      this.identity.namesOf([createdByUserId]),
    ]);
    const held = (toShip.get(id) ?? 0) + (reserved.get(id) ?? 0);
    const salePriceVnd = prices.get(id) ?? sheet.listPriceVnd;
    const costVnd = costOf(product);
    return {
      ...sheet,
      ...{ id, slug: product.slug, version, isSkuFixed, salePriceVnd, sold: product.sold },
      shownStatus: shownStatusOf(sheet.status, product.stock),
      extraCategoryIds: [...sheet.extraCategoryIds],
      images: [...sheet.images],
      compatibility: sheet.compatibility.map((fit) => {
        const { code = '', name = '' } = models.get(fit.modelId) ?? {};
        return { ...fit, code, name };
      }),
      sale: sheet.sale && {
        priceVnd: sheet.sale.priceVnd,
        startsAt: sheet.sale.startsAt.toISOString(),
        endsAt: sheet.sale.endsAt.toISOString(),
      },
      stock: { available: product.stock, held, physical: product.stock + held },
      costVnd: user.maySeeCosts ? costVnd : null,
      profit: user.isManager ? expectedProfit(salePriceVnd, costVnd) : null,
      createdByName: names.get(createdByUserId) ?? null,
      ...{ createdAt: createdAt.toISOString(), updatedAt: updatedAt.toISOString() },
    };
  }

  /** What people did to its sheet, the latest first; its stock has a history of its own. */
  async listHistory(id: number, page: { readonly page: number; readonly perPage: number }): Promise<PartHistoryDto> {
    const events = await this.audit.listOf({ entityType: 'part', entityId: id }, page);
    const items = events.items.map(({ id: eventId, action, actorName, details, occurredAt }) => ({
      ...{ id: eventId, action, actorName, createdAt: occurredAt },
      changes: (details?.changes ?? {}) as Changes,
    }));
    return { ...events, items };
  }

  /** What a customer pays now, by part. */
  private async salePrices(records: readonly IPartRecord[]): Promise<ReadonlyMap<number, number>> {
    const prices = await this.pricing.salePrices(records.map(({ product }) => ({ ...product, partnerId: null })));
    return new Map([...prices].map(([id, { salePriceVnd }]) => [id, salePriceVnd]));
  }
}
