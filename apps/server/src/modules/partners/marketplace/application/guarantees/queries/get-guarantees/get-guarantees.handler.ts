import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { NotFoundError } from '#common/domain/errors.js';
import { guaranteeMemo } from '../../../../domain/guarantees/guarantee.entity.js';
import { quoteGuarantee } from '../../../../domain/guarantees/guarantee.policy.js';
import { GUARANTEE_REPOSITORY, type IGuaranteeRepository } from '../../ports/guarantee.repository.interface.js';
import { type IListingRepository, LISTING_REPOSITORY } from '../../../listings/ports/listing.repository.interface.js';
import { type IMarketplaceOptions, MARKETPLACE_OPTIONS } from '../../../shared/ports/marketplace-options.interface.js';
import { type IPartnerRepository, PARTNER_REPOSITORY } from '../../../partners/ports/partner.repository.interface.js';
import { type IListingGuaranteesView, toGuaranteeView } from '../guarantee.view.js';
import { GetGuaranteesQuery } from './get-guarantees.query.js';
import { PoliciesFacade } from '../../../../../../operations/policies/index.js';

@QueryHandler(GetGuaranteesQuery)
export class GetGuaranteesHandler implements IQueryHandler<GetGuaranteesQuery> {
  constructor(
    @Inject(LISTING_REPOSITORY) private readonly listings: IListingRepository,
    @Inject(PARTNER_REPOSITORY) private readonly partners: IPartnerRepository,
    @Inject(GUARANTEE_REPOSITORY) private readonly guarantees: IGuaranteeRepository,
    @Inject(MARKETPLACE_OPTIONS) private readonly options: IMarketplaceOptions,
    private readonly policies: PoliciesFacade,
  ) {}

  async execute({ listingId, sellerUserId }: GetGuaranteesQuery): Promise<IListingGuaranteesView> {
    const listing = await this.listings.find(listingId);
    const partner = listing && (await this.partners.find({ id: listing.props.partnerId }));
    if (!partner || (sellerUserId !== undefined && partner.props.userId !== sellerUserId))
      throw new NotFoundError('The requested record was not found.');

    const { status, stock, version: listingVersion } = listing.props;
    const isQuoted = status === 'approved' && stock > 0;
    const quote = isQuoted ? quoteGuarantee(await this.policies.findLatest('marketplace'), listing.props) : null;
    const guarantees = await this.guarantees.list([listingId]);
    const due = guarantees.find(({ awaitsTransfer }) => awaitsTransfer)?.props;
    return {
      listingId,
      listingVersion,
      quote,
      isPolicyRequired: isQuoted && quote === null,
      guarantees: guarantees.map(toGuaranteeView),
      transfer: due
        ? {
            guaranteeId: due.id,
            amountVnd: due.terms.requiredVnd,
            memo: guaranteeMemo(due.id),
            account: this.options.receivingAccount,
          }
        : null,
    };
  }
}
