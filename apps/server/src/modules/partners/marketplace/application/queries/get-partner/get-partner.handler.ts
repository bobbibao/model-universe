import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { EVIDENCE_STORE, type IEvidenceStore } from '../../ports/evidence.store.interface.js';
import { type IPartnerRepository, PARTNER_REPOSITORY } from '../../ports/partner.repository.interface.js';
import { type IShopRecords, SHOP_RECORDS } from '../../ports/shop-records.interface.js';
import { type IPartnerView, visibleProps } from '../partner.view.js';
import { GetPartnerQuery } from './get-partner.query.js';

@QueryHandler(GetPartnerQuery)
export class GetPartnerHandler implements IQueryHandler<GetPartnerQuery> {
  constructor(
    @Inject(PARTNER_REPOSITORY) private readonly partners: IPartnerRepository,
    @Inject(EVIDENCE_STORE) private readonly evidence: IEvidenceStore,
    @Inject(SHOP_RECORDS) private readonly records: IShopRecords,
  ) {}

  async execute({ where }: GetPartnerQuery): Promise<IPartnerView | null> {
    const isForAdmin = 'partnerId' in where;
    const partner = await this.partners.find(isForAdmin ? { id: where.partnerId } : where);
    if (!partner) return null;
    const { id, userId, evidenceIds, pendingBankChange } = partner.props;
    const [events, identityFiles, bankFiles] = await Promise.all([
      this.partners.listEvents(id),
      this.evidence.list(userId, 'partner_verification', id),
      this.evidence.list(userId, 'partner_bank', id),
    ]);
    return {
      ...visibleProps(partner),
      events,
      evidence: identityFiles.filter((file) => evidenceIds.includes(file.id)),
      bankEvidence: bankFiles.filter((file) => pendingBankChange?.evidenceIds.includes(file.id)),
      ...(isForAdmin && { account: await this.records.findCustomer(userId) }),
    };
  }
}
