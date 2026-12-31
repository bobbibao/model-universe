import { Injectable } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { IPage, IPageRequest } from '#common/application/page.interface.js';
import { containsPattern, FOLD_FROM, FOLD_TO, foldSearch } from '#database/folded-search.js';
import type { ShownStatus } from '../policies/part-status.policy.js';

/** Values of one list are alternatives; an empty or missing one asks for nothing. */
export interface IPartFilter {
  readonly search?: string | undefined;
  readonly categoryIds?: readonly number[] | undefined;
  readonly modelIds?: readonly number[] | undefined;
  readonly conditionIds?: readonly number[] | undefined;
  readonly brandNames?: readonly string[] | undefined;
  readonly series?: readonly string[] | undefined;
  readonly scales?: readonly string[] | undefined;
  readonly statuses?: readonly ShownStatus[] | undefined;
  readonly minPriceVnd?: number | undefined;
  readonly maxPriceVnd?: number | undefined;
  readonly isInStock?: boolean | undefined;
  readonly isOnSale?: boolean | undefined;
}
export type PartSort = 'name' | 'newest' | 'price_asc' | 'price_desc' | 'stock_asc' | 'stock_desc';
/** Customers see parts on sale, and only models somebody checked and nobody hid. */
export type PartAudience = 'customers' | 'staff';

export interface IPartFacts {
  readonly brandNames: readonly string[];
  readonly series: readonly string[];
  readonly scales: readonly string[];
  readonly conditionIds: readonly number[];
  readonly minPriceVnd: number;
  readonly maxPriceVnd: number;
}

const ON_SALE = `(part.sale_price_vnd IS NOT NULL AND part.sale_starts_at <= now() AND part.sale_ends_at > now())`;
/** What a customer pays now; the prices of the shop say the same, see `part-price.policy.ts`. */
const PRICE = `(CASE WHEN ${ON_SALE} THEN part.sale_price_vnd ELSE product.price_vnd END)`;
const STATUS = `(CASE WHEN part.status = 'selling' AND product.stock <= 0 THEN 'sold_out' ELSE part.status END)`;

const SORTS: Readonly<Record<PartSort, string>> = {
  newest: 'product.created_at DESC',
  name: 'product.name ASC',
  price_asc: `${PRICE} ASC`,
  price_desc: `${PRICE} DESC`,
  stock_asc: 'product.stock ASC',
  stock_desc: 'product.stock DESC',
};

const PARTS = 'FROM parts.part part JOIN products.product product ON product.id = part.product_id';
const VISIBLE: Readonly<Record<PartAudience, string>> = { customers: `part.status = 'selling'`, staff: 'true' };
/** The compatible models that an audience may learn of. */
const MODELS: Readonly<Record<PartAudience, string>> = {
  customers: `FROM parts.part_compatibility fit JOIN parts.compatible_model model ON model.id = fit.model_id
              WHERE fit.product_id = part.product_id AND fit.status <> 'unconfirmed' AND model.is_active`,
  staff: `FROM parts.part_compatibility fit JOIN parts.compatible_model model ON model.id = fit.model_id
          WHERE fit.product_id = part.product_id`,
};

/** Everything a part is found by, in small letters without marks; once more without spaces and hyphens. */
const haystack = (audience: PartAudience): string => {
  const text = `concat_ws(' ', product.name, product.sku,
    (SELECT string_agg(concat_ws(' ', category.name, category.name_en, above.name, above.name_en), ' ')
       FROM parts.part_category_link link JOIN parts.part_category category ON category.id = link.category_id
       LEFT JOIN parts.part_category above ON above.id = category.parent_id
      WHERE link.product_id = part.product_id),
    (SELECT string_agg(concat_ws(' ', model.code, model.name, model.name_en, model.name_zh, model.aliases::text,
                                 model.brand_name, model.series, model.version), ' ') ${MODELS[audience]}))`;
  const folded = `translate(lower(${text}), :foldFrom, :foldTo)`;
  return `(SELECT folded || ' ' || translate(folded, ' -', '') FROM (SELECT ${folded} AS folded) said)`;
};

const isGiven = (list: readonly unknown[] | undefined): boolean => list !== undefined && list.length > 0;

@Injectable()
export class PartSearchRepository {
  constructor(private readonly sequelize: Sequelize) {}

  /** The ids in their order. */
  async list(
    filter: IPartFilter,
    { page, perPage }: IPageRequest,
    { audience, sort }: { readonly audience: PartAudience; readonly sort: PartSort },
  ): Promise<IPage<number>> {
    const { where, replacements } = this.conditions(filter, audience);
    const [rows, [count]] = await Promise.all([
      this.sequelize.query<{ id: number }>(
        `SELECT part.product_id AS id ${PARTS} WHERE ${where}
          ORDER BY ${SORTS[sort]}, part.product_id DESC LIMIT :limit OFFSET :offset`,
        {
          replacements: { ...replacements, limit: perPage, offset: (page - 1) * perPage },
          type: QueryTypes.SELECT,
        },
      ),
      this.sequelize.query<{ total: number }>(`SELECT count(*)::integer AS total ${PARTS} WHERE ${where}`, {
        replacements,
        type: QueryTypes.SELECT,
      }),
    ]);
    return { items: rows.map(({ id }) => id), page, perPage, total: count?.total ?? 0 };
  }

  /** Every match. */
  async listIds(filter: IPartFilter, audience: PartAudience): Promise<number[]> {
    const { where, replacements } = this.conditions(filter, audience);
    const rows = await this.sequelize.query<{ id: number }>(`SELECT part.product_id AS id ${PARTS} WHERE ${where}`, {
      replacements,
      type: QueryTypes.SELECT,
    });
    return rows.map(({ id }) => id);
  }

  /** The categories of each part, to count them with those below. */
  listCategoryLinks(audience: PartAudience): Promise<{ readonly partId: number; readonly categoryId: number }[]> {
    return this.sequelize.query(
      `SELECT link.product_id AS "partId", link.category_id AS "categoryId"
         ${PARTS} JOIN parts.part_category_link link ON link.product_id = part.product_id WHERE ${VISIBLE[audience]}`,
      { type: QueryTypes.SELECT },
    );
  }

  /** By compatible model, how many parts it has; one without any is missing. */
  async countByModel(audience: PartAudience): Promise<ReadonlyMap<number, number>> {
    const rows = await this.sequelize.query<{ modelId: number; parts: number }>(
      `SELECT found.id AS "modelId", count(*)::integer AS parts
         ${PARTS} CROSS JOIN LATERAL (SELECT model.id ${MODELS[audience]}) found
        WHERE ${VISIBLE[audience]} GROUP BY found.id`,
      { type: QueryTypes.SELECT },
    );
    return new Map(rows.map(({ modelId, parts }) => [modelId, parts]));
  }

  /** What there is to choose from in the filters of the shop. */
  async facts(): Promise<IPartFacts> {
    const [facts] = await this.sequelize.query<IPartFacts>(
      `SELECT coalesce(array_agg(DISTINCT model.brand_name) FILTER (WHERE model.brand_name IS NOT NULL), '{}') AS "brandNames",
              coalesce(array_agg(DISTINCT model.series) FILTER (WHERE model.series IS NOT NULL), '{}') AS series,
              coalesce(array_agg(DISTINCT model.scale) FILTER (WHERE model.scale IS NOT NULL), '{}') AS scales,
              coalesce(array_agg(DISTINCT part.condition_id), '{}') AS "conditionIds",
              coalesce(min(${PRICE}), 0)::integer AS "minPriceVnd", coalesce(max(${PRICE}), 0)::integer AS "maxPriceVnd"
         ${PARTS} LEFT JOIN LATERAL (SELECT model.brand_name, model.series, model.scale ${MODELS.customers}) model ON true
        WHERE ${VISIBLE.customers}`,
      { type: QueryTypes.SELECT },
    );
    if (!facts) throw new Error('The parts could not be read.');
    return facts;
  }

  private conditions(filter: IPartFilter, audience: PartAudience) {
    const words = foldSearch(filter.search ?? '')
      .split(' ')
      .filter((word) => word !== '');
    // One model has to match all of them: a 1/144 of this brand, not a 1/144 and something else of this brand.
    const ofModel = [
      ...(isGiven(filter.modelIds) ? ['model.id IN (:modelIds)'] : []),
      ...(isGiven(filter.brandNames) ? ['model.brand_name IN (:brandNames)'] : []),
      ...(isGiven(filter.series) ? ['model.series IN (:series)'] : []),
      ...(isGiven(filter.scales) ? ['model.scale IN (:scales)'] : []),
    ];
    const conditions: readonly (readonly [boolean, string])[] = [
      [true, VISIBLE[audience]],
      ...words.map((_, index) => {
        const text = `${haystack(audience)} LIKE`;
        return [true, `(${text} :word${index} OR ${text} :joined${index})`] as const;
      }),
      [
        isGiven(filter.categoryIds),
        `EXISTS (SELECT 1 FROM parts.part_category_link link
                  WHERE link.product_id = part.product_id AND link.category_id IN (:categoryIds))`,
      ],
      [ofModel.length > 0, `EXISTS (SELECT 1 ${MODELS[audience]} AND ${ofModel.join(' AND ')})`],
      [isGiven(filter.conditionIds), 'part.condition_id IN (:conditionIds)'],
      [isGiven(filter.statuses), `${STATUS} IN (:statuses)`],
      [filter.minPriceVnd !== undefined, `${PRICE} >= :minPriceVnd`],
      [filter.maxPriceVnd !== undefined, `${PRICE} <= :maxPriceVnd`],
      [filter.isInStock !== undefined, `product.stock ${filter.isInStock ? '>' : '<='} 0`],
      [filter.isOnSale !== undefined, `${filter.isOnSale ? '' : 'NOT '}${ON_SALE}`],
    ];
    return {
      where: conditions.flatMap(([isAsked, condition]) => (isAsked ? [condition] : [])).join(' AND '),
      replacements: {
        ...filter,
        ...{ foldFrom: FOLD_FROM, foldTo: FOLD_TO },
        ...Object.fromEntries(
          words.flatMap((word, index) => [
            [`word${index}`, containsPattern(word)],
            [`joined${index}`, containsPattern(word.replaceAll('-', '') || word)],
          ]),
        ),
      },
    };
  }
}
