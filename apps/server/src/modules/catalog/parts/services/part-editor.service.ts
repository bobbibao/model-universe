import { Inject, Injectable } from '@nestjs/common';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import { type ITransaction, type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError, ForbiddenError, InvalidRequestError, NotFoundError } from '#common/domain/errors.js';
import { StockFacade } from '../../inventory/index.js';
import { MediaFacade } from '../../media/index.js';
import { PricingFacade } from '../../pricing/index.js';
import { type IPartProduct, PartProductsFacade } from '../../products/index.js';
import type { PartConditionDto } from '../dto/part-condition.dto.js';
import type { AddPartDto, EditPartDto } from '../dto/part.dto.js';
import { assertSale, discountPercentOf } from '../policies/part-price.policy.js';
import {
  assertConsistent,
  assertMayChange,
  changedFields,
  type IPartSheet,
  type SheetField,
} from '../policies/part-sheet.js';
import { assertPublishable, assertStatusChange } from '../policies/part-status.policy.js';
import { PartCategoriesService } from './part-categories.service.js';
import { PartConditionsService } from './part-conditions.service.js';
import { PartModelsService } from './part-models.service.js';
import type { IPartUser } from '../policies/part-rights.policy.js';
import { PartSkuService } from './part-sku.service.js';
import { PartRecords } from './part.records.js';

const SEVERITIES = { light: 'nhẹ', medium: 'trung bình', heavy: 'nặng' } as const;
/** Whose discounts a part has: only its own sale price. */
const saleRef = (partId: number): string => `part-sale:${partId}`;

/** Free text can name people: the log says that it changed, not what it says. */
const FREE_TEXT: ReadonlySet<SheetField> = new Set<SheetField>(['compatibilityNote', 'description', 'sourceNote']);
const changesOf = (fields: readonly SheetField[], before: IPartSheet, after: IPartSheet) =>
  Object.fromEntries(
    fields.map((field) => [
      field,
      FREE_TEXT.has(field) ? { from: null, to: null } : { from: before[field], to: after[field] },
    ]),
  );

/** Lists of ids in one order, so that the same choice is no change. */
const withSortedCategories = <T extends IPartSheet>(sheet: T): T => ({
  ...sheet,
  extraCategoryIds: sheet.extraCategoryIds.toSorted((a, b) => a - b),
});

const toProduct = (id: number, sheet: IPartSheet, condition: PartConditionDto): IPartProduct => ({
  id,
  ...{ sku: sheet.sku, name: sheet.name, description: sheet.description, listPriceVnd: sheet.listPriceVnd },
  ...{ imageUrl: sheet.imageUrl, images: sheet.images, dimensions: sheet.dimensions, packaging: sheet.packaging },
  isNew: condition.isNew,
  conditionNote: `Đồ lẻ · ${condition.name}`,
  defects: sheet.defect ? [`${sheet.defect.place} (${SEVERITIES[sheet.defect.severity]}): ${sheet.defect.effect}`] : [],
  isListed: sheet.status === 'selling',
});

/** Adds and changes parts. */
@Injectable()
export class PartEditorService {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(AUDIT_LOG) private readonly auditLog: IAuditLog,
    private readonly records: PartRecords,
    private readonly products: PartProductsFacade,
    private readonly skus: PartSkuService,
    private readonly categories: PartCategoriesService,
    private readonly conditions: PartConditionsService,
    private readonly models: PartModelsService,
    private readonly media: MediaFacade,
    private readonly pricing: PricingFacade,
    private readonly stock: StockFacade,
  ) {}

  /** Answers with its id. Without the right to publish it is a draft that waits for an admin. */
  add({ stock, sku, ...fields }: AddPartDto, user: IPartUser): Promise<number> {
    return this.unitOfWork.run(async (transaction) => {
      const sheet = withSortedCategories({ ...fields, sku: sku ?? '' });
      // Compared with an empty draft: whoever may not set a price or a status leaves them out.
      const empty = { sku: '', status: 'draft', listPriceVnd: 0, sale: null, warehouseLocation: null } as const;
      assertMayChange(changedFields({ ...sheet, ...empty }, sheet), true, user);
      if (stock && !user.isWarehouse)
        throw new ForbiddenError('Ask somebody of the warehouse to receive the units.', {
          reason: 'PART_STOCK_RESERVED',
        });

      const { condition, groupCode } = await this.check(sheet, transaction);
      if (sku !== undefined) await this.skus.requireFree(sku, transaction);
      const named = { ...sheet, sku: sku ?? (await this.skus.next(groupCode, transaction)) };
      const id = await this.products.nextId(transaction);
      await this.products.add(toProduct(id, named, condition), transaction);
      await this.records.add(id, named, user.userId, transaction);
      await this.applySale(id, null, named, transaction);
      if (stock) {
        const { quantity, unitCostVnd } = stock;
        const line = { productId: id, quantity, importPriceVnd: unitCostVnd ?? 0, location: named.warehouseLocation };
        await this.stock.receive(
          { supplierId: null, source: named.source, note: null, items: [line] },
          { createdByUserId: user.userId, requestKey: `part:${id}` },
          transaction,
        );
      }
      const { name, status, listPriceVnd, categoryId } = named;
      const details = { sku: named.sku, name, status, listPriceVnd, categoryId, quantity: stock?.quantity ?? 0 };
      await this.log('parts.add', id, details, user, transaction);
      return id;
    });
  }

  edit(id: number, { version, ...fields }: EditPartDto, user: IPartUser): Promise<void> {
    return this.unitOfWork.run(async (transaction) => {
      const record = await this.records.lock(id, transaction);
      if (!record) throw new NotFoundError('The part was not found.');
      const before = withSortedCategories(record.sheet);
      const after = withSortedCategories(fields);
      const changed = changedFields(before, after);
      if (changed.length === 0) return;
      if (record.version !== version)
        throw new ConflictError('Somebody changed the part. Reload it before you save.', { reason: 'PART_CHANGED' });

      assertMayChange(changed, before.status === 'draft', user);
      assertStatusChange(before.status, after.status);
      if (after.sku !== before.sku) {
        if (await this.products.hasHistory(id, transaction))
          throw new ConflictError('Orders or receipts have this SKU already.', { reason: 'SKU_FIXED' });
        await this.skus.requireFree(after.sku, transaction);
      }
      const { condition } = await this.check(after, transaction);
      await this.products.save(toProduct(id, after, condition), transaction);
      await this.records.save(record, after, transaction);
      await this.applySale(id, before, after, transaction);
      await this.log(
        'parts.edit',
        id,
        { sku: after.sku, changes: changesOf(changed, before, after) },
        user,
        transaction,
      );
    });
  }

  /** What the sheet names exists, and a part on sale can be on sale. */
  private async check(sheet: IPartSheet, transaction: ITransaction) {
    assertConsistent(sheet);
    const groupCode = await this.categories.lockGroupCode([sheet.categoryId, ...sheet.extraCategoryIds], transaction);
    const condition = (await this.conditions.list(transaction)).find(({ id }) => id === sheet.conditionId);
    if (!condition)
      throw new InvalidRequestError('Choose an existing condition.', { reason: 'PART_CONDITION_UNKNOWN' });
    const modelIds = sheet.compatibility.map(({ modelId }) => modelId);
    if ((await this.models.byId(modelIds, transaction)).size !== modelIds.length)
      throw new InvalidRequestError('Choose existing models.', { reason: 'MODEL_UNKNOWN' });
    if (sheet.sale) assertSale(sheet.listPriceVnd, sheet.sale);
    if (sheet.status === 'selling')
      assertPublishable({
        hasRealPhoto: this.media.isUploadedPicture(sheet.imageUrl),
        listPriceVnd: sheet.listPriceVnd,
        isDefectRequired: condition.requiresDefect,
        defect: sheet.defect,
      });
    return { condition, groupCode };
  }

  /** The sale price is a discount like any other, so carts and orders ask `pricing` as always. */
  private async applySale(
    id: number,
    before: IPartSheet | null,
    { listPriceVnd, sale }: IPartSheet,
    transaction: ITransaction,
  ): Promise<void> {
    const isSame = before?.listPriceVnd === listPriceVnd && JSON.stringify(before.sale) === JSON.stringify(sale);
    if (isSame || (!before && !sale)) return;
    const campaignRef = saleRef(id);
    await this.pricing.endDiscounts(campaignRef, transaction);
    if (!sale || sale.endsAt <= new Date()) return;
    const { priceVnd, startsAt, endsAt } = sale;
    const items = [{ productId: id, percent: discountPercentOf(listPriceVnd, priceVnd) }];
    await this.pricing.startDiscounts({ campaignRef, startsAt, endsAt, items }, transaction);
  }

  private log(
    action: string,
    entityId: number,
    details: object,
    { userId: actorUserId }: IPartUser,
    transaction: ITransaction,
  ): Promise<void> {
    return this.auditLog.record({ actorUserId, action, entityType: 'part', entityId, details }, transaction);
  }
}
