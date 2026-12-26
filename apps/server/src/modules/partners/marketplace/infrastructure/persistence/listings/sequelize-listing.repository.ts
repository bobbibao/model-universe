import { Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import { SellerListingsFacade } from '../../../../../catalog/products/index.js';
import type {
  IListingEvent,
  IListingFilter,
  IListingPage,
  IListingRepository,
  INewListingEvent,
} from '../../../application/listings/ports/listing.repository.interface.js';
import { type IListingProps, Listing, type ListingStatus } from '../../../domain/listings/listing.entity.js';
import { PartnerListingEventModel } from './partner-listing-event.model.js';

const restore = (props: IListingProps | null): Listing | null => props && Listing.restore(props);

/** The goods are kept by `products`; what happened to them is kept here. */
@Injectable()
export class SequelizeListingRepository implements IListingRepository {
  constructor(private readonly products: SellerListingsFacade) {}

  nextId(transaction: ITransaction): Promise<number> {
    return this.products.nextId(transaction);
  }

  add({ props }: Listing, galleryUrls: readonly string[], transaction: ITransaction): Promise<void> {
    return this.products.add(props, galleryUrls, transaction);
  }

  async find(id: number, transaction?: ITransaction): Promise<Listing | null> {
    return restore(await this.products.find(id, transaction));
  }

  async findByRequestKey(partnerId: number, requestKey: string, transaction: ITransaction): Promise<Listing | null> {
    return restore(await this.products.findByRequestKey(partnerId, requestKey, transaction));
  }

  async lockById(id: number, transaction: ITransaction): Promise<Listing | null> {
    return restore(await this.products.lockById(id, transaction));
  }

  async lockByPartner(partnerId: number, transaction: ITransaction, status?: ListingStatus): Promise<Listing[]> {
    return (await this.products.lockByPartner(partnerId, transaction, status)).map((props) => Listing.restore(props));
  }

  save({ props }: Listing, transaction: ITransaction): Promise<void> {
    return this.products.save(props, transaction);
  }

  replaceGallery(id: number, galleryUrls: readonly string[], transaction: ITransaction): Promise<void> {
    return this.products.replaceGallery(id, galleryUrls, transaction);
  }

  listGallery(id: number): Promise<string[]> {
    return this.products.listGallery(id);
  }

  countOpen(partnerId: number, transaction: ITransaction, exceptId?: number): Promise<number> {
    return this.products.countOpen(partnerId, transaction, exceptId);
  }

  async list(filter: IListingFilter): Promise<IListingPage> {
    const { listings, count } = await this.products.list(filter);
    return { listings: listings.map((props) => Listing.restore(props)), count };
  }

  countByStatus(partnerIds: readonly number[]): Promise<Record<number, Partial<Record<ListingStatus, number>>>> {
    return this.products.countByStatus(partnerIds);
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
}
