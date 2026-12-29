import CatalogTreeService, { lockCatalog } from './catalog/CatalogTreeService';
import { productHasHistory } from './catalog/ProductHistory';
import { createHash } from 'crypto';
import DatabaseProvider from '../database/Database.Provider';
import ProductModel from '../database/client/models/Product.Model';
import { uniquePhotosMissing } from './catalog/ProductConditionValidation';
import UserModel from '../database/internal/models/User.Model';
import PromotionAuditModel from '../database/client/models/PromotionAudit.Model';
import HttpError from '../../../shared/server/utils/HttpError';
import type { ProductBulkChanges, ProductBulkResult } from '../../../shared/product-bulk';
import ProductOwnershipService from './ProductOwnershipService';
import type { Transaction } from 'sequelize';
import { parseProductBulk } from './catalog/ProductBulkInput';

const conflict = () =>
  HttpError.conflict('Products changed or are not eligible. Reload and select them again.', 'BULK_PRODUCT_CHANGED');

// One product refuses the whole update, so the message names each one and why (at most a few: it is shown as a toast).
const MAX_NAMED_PRODUCTS = 5;
const blocked = (problems: string[]) => {
  const more = problems.length - MAX_NAMED_PRODUCTS;
  const named = problems.slice(0, MAX_NAMED_PRODUCTS).join('\n');
  return HttpError.conflict(
    `Chưa cập nhật sản phẩm nào vì:\n${named}${more > 0 ? `\n… và ${more} sản phẩm khác.` : ''}`,
    'BULK_PRODUCT_BLOCKED',
  );
};

// Why this product cannot go on sale, by the rules of the editor (ProductService.update); undefined when it can.
const publishProblem = async (product: ProductModel, itemType: unknown, transaction: Transaction) => {
  if (product.catalogCanonicalId) return 'đã gộp vào sản phẩm khác';
  if (product.publicationRequiresIntake) return 'phải đăng bán từ hồ sơ thu/cầm sau khi nhập kho';
  if (itemType === 'preowned' && uniquePhotosMissing(product.stock, product.imageUrl))
    return 'hàng 2hand cần ít nhất một ảnh thật';
  try {
    await ProductOwnershipService.assertSaleAllowed(product.id, transaction);
  } catch (error) {
    if (error instanceof HttpError) return 'tài sản cầm cố hoặc tranh chấp chưa chuyển quyền sở hữu';
    throw error;
  }
  return undefined;
};

export default class ProductBulkService {
  async update(actorUserId: number, input: unknown): Promise<ProductBulkResult> {
    const request = parseProductBulk(input);
    const digest = createHash('sha256')
      .update(JSON.stringify({ items: request.items, changes: request.changes }))
      .digest('hex');
    return DatabaseProvider.getInstance().transaction(async (transaction) => {
      // Serializes retries for one actor, including the same key with a different set of rows.
      const actor = await UserModel.findByPk(actorUserId, { transaction, lock: transaction.LOCK.UPDATE });
      if (!actor?.isActive || actor.role !== 'ADMIN') throw HttpError.forbidden();
      const previous = await PromotionAuditModel.findOne({
        where: { actorUserId, entityType: 'product_bulk_request', entityId: actorUserId, action: request.requestKey },
        transaction,
      });
      if (previous) {
        if (previous.newValue?.digest !== digest) throw conflict();
        return previous.newValue.result as ProductBulkResult;
      }
      const { changes } = request;
      await lockCatalog(transaction);
      const ids = request.items.map((item) => item.id);
      const parents = await ProductModel.findAll({
        where: { id: ids },
        order: [['id', 'ASC']],
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (parents.length !== ids.length) throw conflict();
      // Taking products off sale is always possible, whatever else is wrong with them.
      const isOnlyArchive = changes.isArchived === true && Object.keys(changes).length === 1;
      const problems: string[] = [];
      for (const [index, product] of parents.entries()) {
        const block = (reason: string) => problems.push(`#${product.id} ${product.name}: ${reason}`);
        if (product.partnerId) throw conflict();
        if (new Date(product.updatedAt).toISOString() !== request.items[index].expectedUpdatedAt) {
          block('vừa được sửa ở nơi khác, hãy tải lại danh sách');
          continue;
        }
        if (product.catalogReviewRequired && !isOnlyArchive) {
          block('cần kiểm tra lại thông tin trong trang chi tiết trước');
          continue;
        }
        const goesOnSale =
          changes.isArchived === false && (product.isArchived || product.listingStatus !== 'published');
        const problem =
          goesOnSale && (await publishProblem(product, changes.condition ?? product.itemTypeKey, transaction));
        if (problem) block(problem);
        else if (
          changes.isFeatured === true &&
          ((product.isArchived && !goesOnSale) ||
            (changes.inventoryStatus ?? product.inventoryStatus) !== 'available' ||
            (product.listingStatus !== 'published' && !goesOnSale))
        )
          block('chỉ sản phẩm đang bán mới bật nổi bật được');
      }
      if (problems.length) throw blocked(problems);
      const saleState: ProductBulkChanges & { listingStatus?: string } =
        changes.isArchived === undefined
          ? {}
          : changes.isArchived
            ? { isFeatured: false }
            : { listingStatus: 'published' };
      let updatedCount = 0;
      for (const product of parents) {
        // Condition belongs to one physical SKU. Never reclassify its other condition options.
        let selection = {};
        if (changes.condition !== undefined || changes.conditionNodeIds !== undefined) {
          const next = await new CatalogTreeService().selection({ ...product.get({ plain: true }), ...changes, itemTypeKey: changes.condition ?? product.itemTypeKey }, product, transaction);
          if (next.combinationKey !== product.combinationKey && (product.stock > 0 || await productHasHistory(product.id, transaction))) throw conflict();
          if (!product.isArchived && next.itemTypeKey === 'preowned' && uniquePhotosMissing(product.stock, product.imageUrl)) throw conflict();
          selection = next;
        }
        const entries = Object.entries({ ...changes, ...saleState, ...selection }).filter(([key, value]) => JSON.stringify(product.get(key)) !== JSON.stringify(value));
        if (!entries.length) continue;
        const before = Object.fromEntries(entries.map(([key]) => [key, product.get(key) ?? null]));
        const patch = Object.fromEntries(entries);
        await product.update(patch, { transaction });
        await PromotionAuditModel.create(
          {
            actorUserId,
            entityType: 'product_catalog',
            entityId: product.id,
            action: 'bulk_update',
            oldValue: before,
            newValue: { ...patch, requestKey: request.requestKey },
          },
          { transaction },
        );
        updatedCount++;
      }
      const result = { selectedCount: ids.length, updatedCount };
      await PromotionAuditModel.create(
        {
          actorUserId,
          entityType: 'product_bulk_request',
          entityId: actorUserId,
          action: request.requestKey,
          oldValue: null,
          newValue: { digest, result },
        },
        { transaction },
      );
      return result;
    });
  }
}
