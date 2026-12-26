import { Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { IListingPhotoRepository } from '../../../application/listings/ports/listing-photo.repository.interface.js';
import type { IListingPhoto, INewListingPhoto } from '../../../domain/listings/listing-photo.js';
import { PartnerMediaModel } from '../partners/partner-media.model.js';

const toPhoto = (row: PartnerMediaModel): IListingPhoto => ({
  id: row.id as number,
  ownerUserId: row.ownerUserId,
  url: row.url,
  sha256: row.sha256,
  originalName: row.originalName,
  publicationConsentAt: row.publicationConsentAt,
});

const inOrder = <K extends 'id' | 'url'>(
  photos: readonly IListingPhoto[],
  key: K,
  wanted: readonly IListingPhoto[K][],
) => wanted.flatMap((value) => photos.find((photo) => photo[key] === value) ?? []);

@Injectable()
export class SequelizeListingPhotoRepository implements IListingPhotoRepository {
  async add(photos: readonly INewListingPhoto[], transaction: ITransaction): Promise<IListingPhoto[]> {
    const rows = await PartnerMediaModel.bulkCreate(
      photos.map((photo) => ({ ...photo })),
      { transaction: toSequelizeTransaction(transaction) },
    );
    return rows.map(toPhoto);
  }

  async listOwned(ids: readonly number[], ownerUserId: number, transaction: ITransaction): Promise<IListingPhoto[]> {
    const rows = await PartnerMediaModel.findAll({
      where: { id: [...ids], ownerUserId },
      transaction: toSequelizeTransaction(transaction),
    });
    return inOrder(rows.map(toPhoto), 'id', ids);
  }

  async listByUrl(urls: readonly string[]): Promise<IListingPhoto[]> {
    const rows = await PartnerMediaModel.findAll({ where: { url: [...urls] } });
    return inOrder(rows.map(toPhoto), 'url', urls);
  }
}
