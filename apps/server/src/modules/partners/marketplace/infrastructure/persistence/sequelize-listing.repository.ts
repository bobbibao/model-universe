import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { col, fn, literal, Op, QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { productSlug } from '#common/domain/product-slug.js';
import { nextId } from '#database/next-id.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type {
  IListingEvent,
  IListingFilter,
  IListingPage,
  IListingRepository,
  INewListingEvent,
} from '../../application/ports/listing.repository.interface.js';
import { Listing, type ListingStatus } from '../../domain/listing.entity.js';
import { PartnerListingEventModel } from './partner-listing-event.model.js';
import { PartnerListingModel } from './partner-listing.model.js';

const HAS_SELLER = { [Op.ne]: null };

const toRow = ({ props }: Listing) => {
  const { status, version, requestKey, requestDigest, ...columns } = props;
  return {
    ...columns,
    listingStatus: status,
    listingVersion: version,
    listingRequestKey: requestKey,
    listingRequestDigest: requestDigest,
    // Nothing in this module puts goods on sale.
    isArchived: true,
  };
};

const toListing = (row: PartnerListingModel): Listing =>
  Listing.restore({
    id: row.id as number,
    partnerId: row.partnerId,
    sku: row.sku,
    status: row.listingStatus,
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
    condition: row.condition,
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

@Injectable()
export class SequelizeListingRepository implements IListingRepository {
  constructor(private readonly sequelize: Sequelize) {}

  nextId(transaction: ITransaction): Promise<number> {
    return nextId(this.sequelize, 'products.product', transaction);
  }

  async add(listing: Listing, galleryUrls: readonly string[], transaction: ITransaction): Promise<void> {
    const inTransaction = toSequelizeTransaction(transaction);
    const uuid = randomUUID();
    const slug = productSlug(listing.props.name);
    const isTaken = (await PartnerListingModel.count({ where: { slug }, transaction: inTransaction })) > 0;
    await PartnerListingModel.create(
      {
        ...toRow(listing),
        uuid,
        slug: isTaken ? `${slug.slice(0, 110)}-${uuid.slice(0, 6)}` : slug,
        productionDate: new Date(),
      },
      { transaction: inTransaction },
    );
    await this.addGallery(listing.props.id, galleryUrls, transaction);
  }

  async find(id: number, transaction?: ITransaction): Promise<Listing | null> {
    const row = await PartnerListingModel.findOne({
      where: { id, partnerId: HAS_SELLER },
      transaction: transaction ? toSequelizeTransaction(transaction) : null,
    });
    return row && toListing(row);
  }

  async findByRequestKey(partnerId: number, requestKey: string, transaction: ITransaction): Promise<Listing | null> {
    const row = await PartnerListingModel.findOne({
      where: { partnerId, listingRequestKey: requestKey },
      transaction: toSequelizeTransaction(transaction),
    });
    return row && toListing(row);
  }

  async lockById(id: number, transaction: ITransaction): Promise<Listing | null> {
    const inTransaction = toSequelizeTransaction(transaction);
    const row = await PartnerListingModel.findOne({
      where: { id, partnerId: HAS_SELLER },
      transaction: inTransaction,
      lock: inTransaction.LOCK.UPDATE,
    });
    return row && toListing(row);
  }

  async lockByPartner(partnerId: number, transaction: ITransaction, status?: ListingStatus): Promise<Listing[]> {
    const inTransaction = toSequelizeTransaction(transaction);
    const rows = await PartnerListingModel.findAll({
      where: { partnerId, ...(status && { listingStatus: status }) },
      order: [['id', 'ASC']],
      transaction: inTransaction,
      lock: inTransaction.LOCK.UPDATE,
    });
    return rows.map(toListing);
  }

  async save(listing: Listing, transaction: ITransaction): Promise<void> {
    await PartnerListingModel.update(toRow(listing), {
      where: { id: listing.props.id },
      transaction: toSequelizeTransaction(transaction),
    });
  }

  async replaceGallery(id: number, galleryUrls: readonly string[], transaction: ITransaction): Promise<void> {
    await this.sequelize.query('DELETE FROM products.product_image WHERE product_id = :id', {
      replacements: { id },
      transaction: toSequelizeTransaction(transaction),
    });
    await this.addGallery(id, galleryUrls, transaction);
  }

  async listGallery(id: number): Promise<string[]> {
    const rows = await this.sequelize.query<{ url: string }>(
      'SELECT url FROM products.product_image WHERE product_id = :id ORDER BY sort_order, id',
      { replacements: { id }, type: QueryTypes.SELECT },
    );
    return rows.map(({ url }) => url);
  }

  countOpen(partnerId: number, transaction: ITransaction, exceptId?: number): Promise<number> {
    return PartnerListingModel.count({
      where: {
        partnerId,
        listingStatus: { [Op.ne]: 'hidden' },
        ...(exceptId !== undefined && { id: { [Op.ne]: exceptId } }),
      },
      transaction: toSequelizeTransaction(transaction),
    });
  }

  async list({ partnerId, offset, limit }: IListingFilter): Promise<IListingPage> {
    const isOfOneSeller = partnerId !== undefined;
    const { rows, count } = await PartnerListingModel.findAndCountAll({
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

  async countByStatus(partnerIds: readonly number[]): Promise<Record<number, Partial<Record<ListingStatus, number>>>> {
    const rows = await PartnerListingModel.findAll({
      attributes: ['partnerId', 'listingStatus', [fn('count', col('id')), 'total']],
      where: { partnerId: [...partnerIds] },
      group: ['partnerId', 'listingStatus'],
    });
    const counts: Record<number, Partial<Record<ListingStatus, number>>> = {};
    for (const row of rows)
      counts[row.partnerId] = { ...counts[row.partnerId], [row.listingStatus]: Number(row.get('total')) };
    return counts;
  }

  async addEvent({ listingId, ...event }: INewListingEvent, transaction: ITransaction): Promise<void> {
    await PartnerListingEventModel.create(
      { ...event, productId: listingId },
      { transaction: toSequelizeTransaction(transaction) },
    );
  }

  async listEvents(listingId: number): Promise<IListingEvent[]> {
    const rows = await PartnerListingEventModel.findAll({
      where: { productId: listingId },
      order: [['id', 'ASC']],
    });
    return rows.map(({ id, partnerId, actorUserId, version, action, details, createdAt }) => ({
      id: id as number,
      listingId,
      partnerId,
      actorUserId,
      version,
      action,
      details,
      createdAt: createdAt as Date,
    }));
  }

  async wasPublished(id: number, transaction: ITransaction): Promise<boolean> {
    const count = await PartnerListingEventModel.count({
      where: { productId: id, action: 'published' },
      transaction: toSequelizeTransaction(transaction),
    });
    return count > 0;
  }

  private async addGallery(id: number, urls: readonly string[], transaction: ITransaction): Promise<void> {
    if (urls.length === 0) return;
    await this.sequelize.query(
      `INSERT INTO products.product_image (product_id, url, sort_order, created_at, updated_at)
       SELECT :id, url, position - 1, now(), now()
         FROM jsonb_array_elements_text(CAST(:urls AS jsonb)) WITH ORDINALITY AS picture (url, position)`,
      { replacements: { id, urls: JSON.stringify(urls) }, transaction: toSequelizeTransaction(transaction) },
    );
  }
}
