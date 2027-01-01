import { Injectable } from '@nestjs/common';
import { NotFoundError } from '#common/domain/errors.js';
import { foldSearch } from '#database/folded-search.js';
import { PricingFacade } from '../../pricing/index.js';
import { PartProductsFacade } from '../../products/index.js';
import type { PartCategoryDto } from '../dto/part-category.dto.js';
import type { PartConditionDto } from '../dto/part-condition.dto.js';
import type { PartModelDto } from '../dto/part-model.dto.js';
import type {
  ListShopPartsDto,
  PartSuggestionsDto,
  ShopPartCardDto,
  ShopPartDto,
  ShopPartFiltersDto,
  ShopPartPageDto,
} from '../dto/part-shop.dto.js';
import { shownCategories, withBelow } from '../policies/category-tree.policy.js';
import { type IPartFilter, PartSearchRepository } from '../repositories/part-search.repository.js';
import { PartCategoriesService } from './part-categories.service.js';
import { PartConditionsService } from './part-conditions.service.js';
import { PartModelsService } from './part-models.service.js';
import { type IPartRecord, PartRecords } from './part.records.js';

const MAX_SUGGESTED = 6;
/** No part has this id: a filter for something unknown finds nothing. */
const NOTHING = 0;
/** What still fits the ids of the database. */
const ID = /^\d{1,9}$/;

interface IShopLabels {
  /** Without hidden ones. */
  readonly categories: readonly PartCategoryDto[];
  readonly conditions: readonly PartConditionDto[];
  readonly models: ReadonlyMap<number, PartModelDto>;
  readonly prices: Awaited<ReturnType<PricingFacade['salePrices']>>;
}

const toLabel = ({ slug, name, nameEn }: PartCategoryDto) => ({ slug, name, nameEn });

/** The main category first; hidden ones are left out. */
const categoriesOf = ({ sheet }: IPartRecord, { categories }: IShopLabels): PartCategoryDto[] =>
  [sheet.categoryId, ...sheet.extraCategoryIds].flatMap(
    (id) => categories.find((category) => category.id === id) ?? [],
  );

/** Models somebody checked and nobody hid. */
const modelsOf = ({ sheet }: IPartRecord, { models }: IShopLabels) =>
  sheet.compatibility.flatMap(({ modelId, status, note }) => {
    const model = models.get(modelId);
    return !model?.isActive || status === 'unconfirmed' ? [] : [{ model, status, note }];
  });

const toCard = (record: IPartRecord, labels: IShopLabels): ShopPartCardDto => {
  const { id, sheet, product, updatedAt } = record;
  const [category] = categoriesOf(record, labels);
  const condition = labels.conditions.find((known) => known.id === sheet.conditionId);
  const price = labels.prices.get(id);
  return {
    ...{ id, slug: product.slug, sku: sheet.sku, name: sheet.name, imageUrl: sheet.imageUrl },
    category: category ? toLabel(category) : null,
    condition: {
      ...{ key: condition?.key ?? '', name: condition?.name ?? '', nameEn: condition?.nameEn ?? null },
      isNew: condition?.isNew ?? false,
    },
    modelNames: modelsOf(record, labels).map(({ model }) => model.name),
    ...{ listPriceVnd: sheet.listPriceVnd, salePriceVnd: price?.salePriceVnd ?? sheet.listPriceVnd },
    discountPercent: Math.round(price?.discountPercent ?? 0),
    saleEndsAt: price?.discountEndsAt?.toISOString() ?? null,
    ...{ stock: product.stock, sold: product.sold, updatedAt: updatedAt.toISOString() },
  };
};

/** The parts as customers see them: never what they cost, where they are from or where they lie. */
@Injectable()
export class PartsShopService {
  constructor(
    private readonly search: PartSearchRepository,
    private readonly records: PartRecords,
    private readonly products: PartProductsFacade,
    private readonly categories: PartCategoriesService,
    private readonly conditions: PartConditionsService,
    private readonly models: PartModelsService,
    private readonly pricing: PricingFacade,
  ) {}

  async list({ page, perPage, sort, ...asked }: ListShopPartsDto): Promise<ShopPartPageDto> {
    const filter = await this.toFilter(asked);
    const found = await this.search.list(filter, { page, perPage }, { audience: 'customers', sort });
    const records = await this.records.find(found.items);
    const labels = await this.labelsOf(records);
    return { items: records.map((record) => toCard(record, labels)), page, perPage, total: found.total };
  }

  /** By slug or by id. */
  async get(key: string): Promise<ShopPartDto> {
    const id = ID.test(key) ? Number(key) : await this.products.findIdBySlug(key);
    const [record] = id === null ? [] : await this.records.find([id]);
    if (record?.sheet.status !== 'selling') throw new NotFoundError('The part was not found.');
    const { sheet } = record;
    const labels = await this.labelsOf([record]);
    return {
      ...toCard(record, labels),
      images: [...sheet.images],
      categories: categoriesOf(record, labels).map(toLabel),
      models: modelsOf(record, labels).map(({ model, status, note }) => ({
        ...{ code: model.code, name: model.name, brandName: model.brandName, series: model.series },
        ...{ modelVersion: model.modelVersion, scale: model.scale, imageUrl: model.imageUrl, status, note },
      })),
      ...{ compatibilityNote: sheet.compatibilityNote, defect: sheet.defect, dimensions: sheet.dimensions },
      ...{ joint: sheet.joint, description: sheet.description },
    };
  }

  /** What the filters offer: only what finds something, except the menu, which shows every category. */
  async filters(): Promise<ShopPartFiltersDto> {
    const [listed, conditions, models, facts] = await Promise.all([
      this.categories.listCounted('customers'),
      this.conditions.list(),
      this.models.listUsed('customers'),
      this.search.facts(),
    ]);
    const { brandNames, series, scales, conditionIds, minPriceVnd, maxPriceVnd } = facts;
    const shown = shownCategories(listed);
    return {
      categories: shown.map(({ parentId, partCount, imageUrl, description, ...category }) => ({
        ...toLabel({ parentId, imageUrl, description, ...category }),
        ...{ partCount, imageUrl, description },
        parentSlug: shown.find(({ id }) => id === parentId)?.slug ?? null,
      })),
      models: models.map(({ code, name, imageUrl, partCount }) => ({ code, name, imageUrl, partCount })),
      ...{ brandNames: [...brandNames], series: [...series], scales: [...scales], minPriceVnd, maxPriceVnd },
      conditions: conditions
        .filter(({ id }) => conditionIds.includes(id))
        .map(({ key, name, nameEn, isNew }) => ({ key, name, nameEn, isNew })),
    };
  }

  /** While somebody types: parts, models and categories with these words in their names. */
  async suggest(search: string): Promise<PartSuggestionsDto> {
    const words = foldSearch(search);
    const [found, models, categories] = await Promise.all([
      this.list({
        ...{ page: 1, perPage: MAX_SUGGESTED, q: search, sort: 'newest' },
        ...{ category: [], model: [], brandName: [], series: [], scale: [], condition: [] },
      }),
      this.models.listUsed('customers', search),
      this.categories.list(),
    ]);
    return {
      parts: found.items.map(({ id, slug, name, imageUrl, salePriceVnd }) => ({
        ...{ id, slug, name, imageUrl, salePriceVnd },
      })),
      models: models.map(({ code, name }) => ({ code, name })),
      categories: shownCategories(categories)
        .filter(({ name, nameEn }) => foldSearch(`${name} ${nameEn ?? ''}`).includes(words))
        .slice(0, MAX_SUGGESTED)
        .map(toLabel),
    };
  }

  private async toFilter(asked: Omit<ListShopPartsDto, 'page' | 'perPage' | 'sort'>): Promise<IPartFilter> {
    const [categories, conditions, models] = await Promise.all([
      asked.category.length ? this.categories.list() : [],
      asked.condition.length ? this.conditions.list() : [],
      asked.model.length ? this.models.listUsed('customers') : [],
    ]);
    const shown = shownCategories(categories);
    const wanted = shown.filter(({ slug }) => asked.category.includes(slug)).map(({ id }) => id);
    const below = withBelow(shown, wanted);
    const orNothing = (isAsked: boolean, ids: readonly number[]) => (isAsked && ids.length === 0 ? [NOTHING] : ids);
    return {
      ...{ search: asked.q, brandNames: asked.brandName, series: asked.series, scales: asked.scale },
      ...{ minPriceVnd: asked.minPriceVnd, maxPriceVnd: asked.maxPriceVnd },
      ...{ isInStock: asked.isInStock, isOnSale: asked.isOnSale },
      categoryIds: orNothing(asked.category.length > 0, [...below]),
      conditionIds: orNothing(
        asked.condition.length > 0,
        conditions.filter(({ key }) => asked.condition.includes(key)).map(({ id }) => id),
      ),
      modelIds: orNothing(
        asked.model.length > 0,
        models.filter(({ code }) => asked.model.includes(code)).map(({ id }) => id),
      ),
    };
  }

  private async labelsOf(records: readonly IPartRecord[]): Promise<IShopLabels> {
    const [categories, conditions, models, prices] = await Promise.all([
      this.categories.list(),
      this.conditions.list(),
      this.models.byId(records.flatMap(({ sheet }) => sheet.compatibility.map(({ modelId }) => modelId))),
      this.pricing.salePrices(records.map(({ product }) => ({ ...product, partnerId: null }))),
    ]);
    return { categories: shownCategories(categories), conditions, models, prices };
  }
}
