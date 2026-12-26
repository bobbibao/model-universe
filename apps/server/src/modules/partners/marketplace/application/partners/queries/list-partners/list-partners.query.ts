import { Query } from '@nestjs/cqrs';
import type { ListingStatus } from '../../../../domain/listing.entity.js';
import type { PartnerStatus } from '../../../../domain/partner.entity.js';
import type { IPartnerFilter } from '../../partner.repository.interface.js';
import type { IPartnerSummary } from '../partner.view.js';

export interface IPartnerQueue {
  readonly rows: readonly IPartnerSummary[];
  readonly count: number;
  /** Listings per seller of this page and per status. */
  readonly listings: Readonly<Record<number, Partial<Record<ListingStatus, number>>>>;
  /** Sellers per status over the whole queue, without the filter. */
  readonly summary: Partial<Record<PartnerStatus, number>>;
}

export class ListPartnersQuery extends Query<IPartnerQueue> {
  constructor(readonly filter: Omit<IPartnerFilter, 'limit'>) {
    super();
  }
}
