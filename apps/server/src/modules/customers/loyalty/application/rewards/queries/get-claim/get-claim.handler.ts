import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { NotFoundError } from '#common/domain/errors.js';
import { MediaFacade } from '../../../../../../catalog/media/index.js';
import { IdentityFacade } from '../../../../../identity/index.js';
import { CLAIM_REPOSITORY, type IClaimRepository } from '../../claim.repository.interface.js';
import { type IPointLedger, POINT_LEDGER } from '../../../points/point-ledger.interface.js';
import { memberBalances } from '../../../../domain/points/member-balances.js';
import { GetClaimQuery, type IClaimView } from './get-claim.query.js';

@QueryHandler(GetClaimQuery)
export class GetClaimHandler implements IQueryHandler<GetClaimQuery> {
  constructor(
    @Inject(POINT_LEDGER) private readonly ledger: IPointLedger,
    @Inject(CLAIM_REPOSITORY) private readonly claims: IClaimRepository,
    private readonly media: MediaFacade,
    private readonly identity: IdentityFacade,
  ) {}

  async execute({ claimId, reader }: GetClaimQuery): Promise<IClaimView> {
    const claim = (await this.claims.find(claimId))?.props;
    if (!claim || (reader !== 'staff' && claim.userId !== reader.userId))
      throw new NotFoundError('The claim was not found.');
    const files = await this.media.listOf(
      { purpose: 'loyalty_claim', recordId: claimId },
      { uploaderUserId: claim.userId },
    );
    const evidence = files.map(({ id, originalName, mimeType, sizeBytes, createdAt }) => ({
      id,
      originalName,
      mimeType,
      sizeBytes,
      createdAt,
    }));
    if (reader !== 'staff') return { ...claim, evidence, member: null, customer: null };
    const contact = (await this.identity.contactsOf([claim.userId])).get(claim.userId);
    const customer = contact ? { name: contact.name, email: contact.email, phone: contact.phone } : null;
    const { tier, lifetime, available } = memberBalances(await this.ledger.totals(claim.userId));
    return { ...claim, evidence, customer, member: { tier: tier.name, lifetime, available } };
  }
}
