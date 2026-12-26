import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { NotFoundError } from '#common/domain/errors.js';
import { IdentityFacade } from '../../../../../../customers/identity/index.js';
import { type IPartnerRepository, PARTNER_REPOSITORY } from '../../ports/partner.repository.interface.js';
import { GetSellerQuery, type ISellerView } from './get-seller.query.js';

@QueryHandler(GetSellerQuery)
export class GetSellerHandler implements IQueryHandler<GetSellerQuery> {
  constructor(
    @Inject(PARTNER_REPOSITORY) private readonly partners: IPartnerRepository,
    private readonly identity: IdentityFacade,
  ) {}

  /** Only a seller whose identity and payout account are checked is public; a restricted one is not. */
  async execute({ partnerId }: GetSellerQuery): Promise<ISellerView> {
    const partner = await this.partners.find({ id: partnerId });
    const isChecked = partner?.canSell && partner.props.status === 'verified';
    if (!isChecked || !(await this.identity.isActiveCustomer(partner.props.userId)))
      throw new NotFoundError('The seller was not found.');
    return { id: partner.props.id, displayName: partner.props.application.displayName };
  }
}
