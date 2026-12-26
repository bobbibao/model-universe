import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { col, fn, literal, Op } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { productSlug } from '#common/domain/product-slug.js';
import { nextId } from '#database/next-id.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { ISellerListing, SellerListingStatus } from '../../../domain/listings/seller-listing.js';
import { type ISellerListingFilter, SellerListingsFacade } from '../../../seller-listings.facade.js';
import { ProductImageModel } from '../products/product-image.model.js';
import { ProductModel } from '../products/product.model.js';

const HAS_SELLER = { [Op.ne]: null };

const toRow = ({ status, version, requestKey, requestDigest, ...columns }: ISellerListing) => {
  return {
    ...columns,
    listingStatus: status,
    listingVersion: version,
    listingRequestKey: requestKey,
    listingRequestDigest: requestDigest,
    // Nothing puts the goods of a seller on sale yet.
    isArchived: true,
  };
};

const toListing = (row: ProductModel): ISellerListing => ({
  id: row.id as number,
  partnerId: Number(row.partnerId),
  sku: row.sku,
  status: row.listingStatus as SellerListingStatus,
  version: row.listingVersion,
  requestKey: row.listingRequestKey,
  requestDigest: row.listingRequestDigest,
  imageUrl: row.imageUrl,
  name: row.name,
  brandName: row.brandName,
  modelCode: row.modelCode ?? '',
  scale: row.scale,
  description: row.description ?? '',
  descriptionEn: row.descriptionEn,
  descriptionVi: row.descriptionVi,
  condition: row.condition as ISellerListing['condition'],
  assemblyState: row.assemblyState,
  boxCondition: row.boxCondition ?? '',
  includedAccessories: row.includedAccessories,
  defects: row.defects,
  priceVnd: row.priceVnd,
  stock: row.stock,
  dispatchDays: row.dispatchDays,
  categoryId: row.categoryId,
  weight: row.weight,
  dimensions: row.dimensions,
});

/** What a seller does not fill in. */
const FACTS_OF_SHOP = {
  inventoryStatus: 'available',
  catalogReviewRequired: false,
  conditionNodeIds: [],
  missingAccessories: [],
  importPriceVnd: 0,
  listPriceVerified: true,
  isFeatured: false,
  serviceReferenceEnabled: true,
  publicationRequiresIntake: false,
  salesChannel: 'web',
};

@Injectable()
export class SequelizeSellerListings extends SellerListingsFacade {
  constructor(private readonly sequelize: Sequelize) {
    super();
  }

  nextId(transaction: ITransaction): Promise<number> {
    return nextId(this.sequelize, 'products.product', transaction);
  }

  async add(listing: ISellerListing, galleryUrls: readonly string[], transaction: ITransaction): Promise<void> {
    const inTransaction = toSequelizeTransaction(transaction);
    const uuid = randomUUID();
    const slug = productSlug(listing.name);
    const isTaken = (await ProductModel.count({ where: { slug }, transaction: inTransaction })) > 0;
    await ProductModel.create(
      {
        ...FACTS_OF_SHOP,
        ...toRow(listing),
        itemTypeKey: listing.condition,
        uuid,
        slug: isTaken ? `${slug.slice(0, 110)}-${uuid.slice(0, 6)}` : slug,
        productionDate: new Date(),
      },
      { transaction: inTransaction },
    );
    await this.addGallery(listing.id, galleryUrls, transaction);
  }

  async find(id: number, transaction?: ITransaction): Promise<ISellerListing | null> {
    const row = await ProductModel.findOne({
      where: { id, partnerId: HAS_SELLER },
      transaction: transaction ? toSequelizeTransaction(transaction) : null,
    });
    return row && toListing(row);
  }

  async findByRequestKey(
    partnerId: number,
    requestKey: string,
    transaction: ITransaction,
  ): Promise<ISellerListing | null> {
    const row = await ProductModel.findOne({
      where: { partnerId, listingRequestKey: requestKey },
      transaction: toSequelizeTransaction(transaction),
    });
    return row && toListing(row);
  }

  async lockById(id: number, transaction: ITransaction): Promise<ISellerListing | null> {
    const inTransaction = toSequelizeTransaction(transaction);
    const row = await ProductModel.findOne({
      where: { id, partnerId: HAS_SELLER },
      transaction: inTransaction,
      lock: inTransaction.LOCK.UPDATE,
    });
    return row && toListing(row);
  }

  async lockByPartner(
    partnerId: number,
    transaction: ITransaction,
    status?: SellerListingStatus,
  ): Promise<ISellerListing[]> {
    const inTransaction = toSequelizeTransaction(transaction);
    const rows = await ProductModel.findAll({
      where: { partnerId, ...(status && { listingStatus: status }) },
      order: [['id', 'ASC']],
      transaction: inTransaction,
      lock: inTransaction.LOCK.UPDATE,
    });
    return rows.map(toListing);
  }

  async save(listing: ISellerListing, transaction: ITransaction): Promise<void> {
    await ProductModel.update(toRow(listing), {
      where: { id: listing.id },
      transaction: toSequelizeTransaction(transaction),
    });
  }

  async replaceGallery(id: number, galleryUrls: readonly string[], transaction: ITransaction): Promise<void> {
    await ProductImageModel.destroy({ where: { productId: id }, transaction: toSequelizeTransaction(transaction) });
    await this.addGallery(id, galleryUrls, transaction);
  }

  async listGallery(id: number): Promise<string[]> {
    const rows = await ProductImageModel.findAll({
      where: { productId: id },
      order: [
        ['sortOrder', 'ASC'],
        ['id', 'ASC'],
      ],
    });
    return rows.map(({ url }) => url);
  }

  countOpen(partnerId: number, transaction: ITransaction, exceptId?: number): Promise<number> {
    return ProductModel.count({
      where: {
        partnerId,
        listingStatus: { [Op.ne]: 'hidden' },
        ...(exceptId !== undefined && { id: { [Op.ne]: exceptId } }),
      },
      transaction: toSequelizeTransaction(transaction),
    });
  }

  async list({ partnerId, offset, limit }: ISellerListingFilter) {
    const isOfOneSeller = partnerId !== undefined;
    const { rows, count } = await ProductModel.findAndCountAll({
      where: { partnerId: isOfOneSeller ? partnerId : HAS_SELLER },
      order: [
        ...(isOfOneSeller
          ? []
          : [[literal(`listing_status = 'review'`), 'DESC'] as [ReturnType<typeof literal>, string]]),
        ['updatedAt', 'DESC'],
        ['id', 'DESC'],
      ],
      offset,
      limit,
    });
    return { listings: rows.map(toListing), count };
  }

  async countByStatus(
    partnerIds: readonly number[],
  ): Promise<Record<number, Partial<Record<SellerListingStatus, number>>>> {
    const rows = await ProductModel.findAll({
      attributes: ['partnerId', 'listingStatus', [fn('count', col('id')), 'total']],
      where: { partnerId: [...partnerIds] },
      group: ['partnerId', 'listingStatus'],
    });
    const counts: Record<number, Partial<Record<SellerListingStatus, number>>> = {};
    for (const row of rows) {
      const partnerId = Number(row.partnerId);
      counts[partnerId] = { ...counts[partnerId], [row.listingStatus]: Number(row.get('total')) };
    }
    return counts;
  }

  private async addGallery(productId: number, urls: readonly string[], transaction: ITransaction): Promise<void> {
    await ProductImageModel.bulkCreate(
      urls.map((url, sortOrder) => ({ productId, url, sortOrder })),
      { transaction: toSequelizeTransaction(transaction) },
    );
  }
}
