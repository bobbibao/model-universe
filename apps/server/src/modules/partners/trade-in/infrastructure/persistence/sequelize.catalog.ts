import { createHash, randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { ConflictError } from '#common/domain/errors.js';
import { productSlug } from '#common/domain/product-slug.js';
import type {
  ICatalog,
  ICatalogProduct,
  IModelFamily,
  INewVariant,
  IStockIntake,
  IStockSource,
} from '../../application/ports/catalog.interface.js';
import type { IConditionNode } from '../../domain/condition-case.policy.js';
import { optionally } from './request-queries.js';

/** The advisory lock today's catalog takes before it changes definitions and identities. */
const CATALOG_LOCK = { namespace: 20_261_027, key: 54 };

const PRODUCT = `id, partner_id AS "partnerId", name, sku, slug, image_url AS "imageUrl", brand_name AS "brandName",
  model_code AS "modelCode", condition, model_family_id AS "modelFamilyId", item_type_key AS "itemTypeKey",
  combination_key AS "combinationKey", price_vnd AS "listPriceVnd",
  pricing_reference_member_vnd AS "sellingPriceVnd", pricing_reference_preowned_vnd AS "preownedPriceVnd",
  target_price_approved_at AS "priceApprovedAt", service_reference_enabled AS "isServiceReference",
  catalog_review_required AS "needsReview", inventory_status = 'available' AS "isAvailable",
  is_archived AS "isArchived", stock,
  NOT is_archived AND inventory_status = 'available' AND listing_status = 'published' AND catalog_canonical_id IS NULL
    AS "isListed"`;

/** The names and the order are part of the digest: reviews of today's shop stay valid. */
const REVIEWED = `sku, price_vnd AS price, pricing_reference_member_vnd AS "pricingReferenceMemberVnd", condition,
  model_family_id AS "modelFamilyId", item_type_key AS "itemTypeKey", condition_node_ids AS "conditionNodeIds",
  condition_note AS "conditionNote", missing_accessories AS "missingAccessories", defects,
  included_accessories AS "includedAccessories", box_condition AS "boxCondition", assembly_state AS "assemblyState",
  image_url AS "imageUrl"`;

/**
 * Products, conditions and stock belong to modules that are not built yet. Trade-in changes only what today's shop
 * changes for it: a new combination of conditions, and the stock of the units it takes in and hands over.
 */
@Injectable()
export class SequelizeCatalog implements ICatalog {
  constructor(private readonly sequelize: Sequelize) {}

  async lockIdentities(transaction: ITransaction): Promise<void> {
    await this.select('SELECT pg_advisory_xact_lock(:namespace, :key)', CATALOG_LOCK, transaction);
  }

  async conditionNodes(transaction?: ITransaction): Promise<ReadonlyMap<number, IConditionNode>> {
    const nodes = await this.select<IConditionNode>(
      `SELECT id, parent_id AS "parentId", name_vi AS "nameVi", selectable, selection_mode AS "selectionMode",
              item_types AS "itemTypes", is_active AS "isActive"
         FROM products.condition_node ORDER BY sort_order, id`,
      {},
      transaction,
    );
    return new Map(nodes.map((node) => [node.id, node]));
  }

  async rememberConditions(
    nodeIds: readonly number[],
    user: Parameters<ICatalog['rememberConditions']>[1],
    transaction: ITransaction,
  ): Promise<void> {
    if (nodeIds.length === 0) return;
    await this.select(
      `INSERT INTO products.condition_usage (node_id, entity_type, entity_id, created_at)
       SELECT id, :type, :id, now() FROM products.condition_node WHERE id IN (:nodeIds)
       ON CONFLICT (node_id, entity_type, entity_id) DO NOTHING`,
      { nodeIds: [...nodeIds], ...user },
      transaction,
    );
  }

  findProduct(id: number, transaction?: ITransaction): Promise<ICatalogProduct | null> {
    return this.findOne('WHERE id = :id', { id }, transaction);
  }

  lockProduct(id: number, transaction: ITransaction): Promise<ICatalogProduct | null> {
    return this.findOne('WHERE id = :id FOR UPDATE', { id }, transaction);
  }

  findByCombination(combinationKey: string, transaction?: ITransaction): Promise<ICatalogProduct | null> {
    return this.findOne('WHERE combination_key = :combinationKey', { combinationKey }, transaction);
  }

  findFirstOfFamily(modelFamilyId: number, transaction: ITransaction): Promise<ICatalogProduct | null> {
    const oldest = 'WHERE model_family_id = :modelFamilyId AND partner_id IS NULL ORDER BY id LIMIT 1';
    return this.findOne(oldest, { modelFamilyId }, transaction);
  }

  async findFamily(id: number, transaction?: ITransaction): Promise<IModelFamily | null> {
    const [family] = await this.select<IModelFamily>(
      `SELECT id, model_code AS "modelCode" FROM products.model_family WHERE id = :id AND partner_id IS NULL`,
      { id },
      transaction,
    );
    return family ?? null;
  }

  async addVariant(variant: INewVariant, transaction: ITransaction): Promise<ICatalogProduct> {
    const { modelFamilyId, baseProductId, itemType, combinationKey, prices, approvedByUserId } = variant;
    const uuid = randomUUID();
    const [created] = await this.select<{ id: number }>(
      `INSERT INTO products.product (
         uuid, slug, sku, name, brand_name, model_code, scale, description, description_en, description_vi,
         category_id, weight, dimensions, packaging, image_url, model_family_id, item_type_key, condition,
         condition_node_ids, combination_key, is_archived, listing_status, publication_requires_intake,
         pricing_reference_member_vnd, price_vnd, buyback_price_vnd, target_price_approved_at,
         target_price_approved_by_user_id, created_at, updated_at)
       SELECT :uuid, :slug, left(base.sku, 170) || :skuSuffix, coalesce(f.identity->>'name', f.name),
              coalesce(f.identity->>'brandName', f.brand_name), f.identity->>'modelCode', f.identity->>'scale',
              f.identity->>'description', f.identity->>'descriptionEn', f.identity->>'descriptionVi',
              cast(f.identity->>'categoryId' AS integer), f.identity->>'weight', f.identity->>'dimensions',
              nullif(f.identity->'packaging', 'null'), base.image_url, f.id, :itemType, :itemType,
              cast(:conditionNodeIds AS jsonb), :combinationKey, true, 'draft', true,
              :sellingPriceVnd, :listPriceVnd, :buybackPriceVnd, now(), :approvedByUserId, now(), now()
         FROM products.model_family f, products.product base
        WHERE f.id = :modelFamilyId AND base.id = :baseProductId
       RETURNING id`,
      {
        uuid,
        slug: await this.freeSlug(modelFamilyId, uuid, transaction),
        skuSuffix: `-${itemType === 'new' ? 'N' : '2H'}-${combinationKey.slice(-10).toUpperCase()}`,
        itemType,
        conditionNodeIds: JSON.stringify(variant.conditionNodeIds),
        combinationKey,
        ...prices,
        approvedByUserId,
        modelFamilyId,
        baseProductId,
      },
      transaction,
    );
    const product = created && (await this.findProduct(created.id, transaction));
    if (!product) throw new Error(`The variant of model ${modelFamilyId} was not created.`);
    return product;
  }

  async listingDigest(productId: number, transaction?: ITransaction): Promise<string> {
    const query = `SELECT ${REVIEWED} FROM products.product WHERE id = :productId`;
    const [listing] = await this.select(query, { productId }, transaction);
    const photos = await this.select<{ url: string }>(
      'SELECT url FROM products.product_image WHERE product_id = :productId ORDER BY sort_order, id',
      { productId },
      transaction,
    );
    // Sorted by code unit, as the digests of today's reviews are.
    const urls = photos.map(({ url }) => url).toSorted((one, other) => (one < other ? -1 : Number(one > other)));
    return createHash('sha256')
      .update(JSON.stringify({ ...listing, photos: urls }))
      .digest('hex');
  }

  async findIntake({ type, id }: IStockSource, transaction: ITransaction): Promise<number | null> {
    const [intake] = await this.select<{ productId: number }>(
      `SELECT product_id AS "productId" FROM products.catalog_intake
        WHERE source_type = :type AND source_id = :sourceId`,
      { type, sourceId: String(id) },
      transaction,
    );
    return intake?.productId ?? null;
  }

  async takeIn(intake: IStockIntake, transaction: ITransaction): Promise<void> {
    const { productId, source, unitCostVnd, actorUserId, ownershipReference } = intake;
    const added = await this.select(
      `INSERT INTO products.catalog_intake (
         product_id, source_type, source_id, quantity, unit_cost_vnd, actor_user_id, snapshot, created_at, updated_at)
       SELECT id, :type, :sourceId, 1, :unitCostVnd, :actorUserId,
              jsonb_build_object('modelFamilyId', model_family_id, 'itemTypeKey', item_type_key,
                                 'conditionNodeIds', condition_node_ids, 'sku', sku), now(), now()
         FROM products.product WHERE id = :productId
       ON CONFLICT (source_type, source_id) DO NOTHING RETURNING id`,
      { productId, type: source.type, sourceId: String(source.id), unitCostVnd, actorUserId },
      transaction,
    );
    if (added.length === 0) throw new ConflictError('This unit was taken into stock before.');
    await this.select(
      `UPDATE products.product
          SET stock = stock + 1, import_price_vnd = :unitCostVnd, updated_at = now(),
              ownership_verified_at = CASE WHEN :isProven THEN now() ELSE ownership_verified_at END,
              ownership_reference = coalesce(:ownershipReference, ownership_reference)
        WHERE id = :productId`,
      { productId, unitCostVnd, ownershipReference, isProven: ownershipReference !== null },
      transaction,
    );
  }

  putOnSale(productId: number, transaction: ITransaction): Promise<void> {
    return this.change(
      `is_archived = false, listing_status = 'published', publication_requires_intake = false`,
      productId,
      transaction,
    );
  }

  quarantine(productId: number, transaction: ITransaction): Promise<void> {
    return this.change(`inventory_status = 'quarantine', listing_status = 'hidden'`, productId, transaction);
  }

  handOver(productId: number, transaction: ITransaction): Promise<void> {
    return this.change('stock = stock - 1, sold = sold + 1', productId, transaction);
  }

  /** The address of the model, made unique the way today's shop does it. */
  private async freeSlug(modelFamilyId: number, uuid: string, transaction: ITransaction): Promise<string> {
    const [family] = await this.select<{ name: string }>(
      `SELECT coalesce(identity->>'name', name) AS name FROM products.model_family WHERE id = :modelFamilyId`,
      { modelFamilyId },
      transaction,
    );
    const slug = productSlug(family?.name ?? '');
    const taken = await this.select('SELECT 1 FROM products.product WHERE slug = :slug', { slug }, transaction);
    return taken.length === 0 ? slug : `${slug}-${uuid.slice(0, 6)}`;
  }

  /** `assignment` is one of the constants above, never input. */
  private async change(assignment: string, productId: number, transaction: ITransaction): Promise<void> {
    const query = `UPDATE products.product SET ${assignment}, updated_at = now() WHERE id = :productId`;
    await this.select(query, { productId }, transaction);
  }

  private async findOne(
    condition: string,
    replacements: Record<string, unknown>,
    transaction?: ITransaction,
  ): Promise<ICatalogProduct | null> {
    const query = `SELECT ${PRODUCT} FROM products.product ${condition}`;
    const [product] = await this.select<ICatalogProduct>(query, replacements, transaction);
    return product ?? null;
  }

  private select<T extends object>(
    query: string,
    replacements: Record<string, unknown>,
    transaction?: ITransaction,
  ): Promise<T[]> {
    return this.sequelize.query<T>(query, { replacements, type: QueryTypes.SELECT, ...optionally(transaction) });
  }
}
