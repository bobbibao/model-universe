import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { NotFoundError } from '#common/domain/errors.js';
import { MediaFacade } from '../../../../../../catalog/media/index.js';
import { IdentityFacade } from '../../../../../identity/index.js';
import { CLAIM_REPOSITORY, type IClaimRepository } from '../../ports/claim.repository.interface.js';
import { GetClaimQuery, type IClaimView } from './get-claim.query.js';

@QueryHandler(GetClaimQuery)
export class GetClaimHandler implements IQueryHandler<GetClaimQuery> {
  constructor(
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
    if (reader !== 'staff') return { ...claim, evidence, customer: null };
    const contact = (await this.identity.contactsOf([claim.userId])).get(claim.userId);
    const customer = contact ? { name: contact.name, email: contact.email, phone: contact.phone } : null;
    return { ...claim, evidence, customer };
  }
}
