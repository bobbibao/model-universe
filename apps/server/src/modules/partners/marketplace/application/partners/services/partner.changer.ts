import { Inject, Injectable } from '@nestjs/common';
import { type ITransaction, type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { NotFoundError } from '#common/domain/errors.js';
import type { Partner } from '../../../domain/partners/partner.entity.js';
import { type IPartnerRepository, PARTNER_REPOSITORY } from '../ports/partner.repository.interface.js';

export interface IPartnerChange {
  readonly partnerId: number;
  /** The version the person saw. */
  readonly expectedVersion: number;
  readonly actorUserId: number;
}

interface IPartnerChangeNote {
  readonly action: string;
  readonly details: Readonly<Record<string, unknown>>;
}

/** One change of a profile in one transaction: owner, version, change, history. */
@Injectable()
export class PartnerChanger {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(PARTNER_REPOSITORY) private readonly partners: IPartnerRepository,
  ) {}

  /** For the seller themselves; someone else's profile looks as if it did not exist. */
  changeOwn(
    change: IPartnerChange,
    work: (partner: Partner, transaction: ITransaction) => Promise<IPartnerChangeNote>,
  ): Promise<void> {
    return this.change(change, work, change.actorUserId);
  }

  /** For an admin. */
  changeAny(
    change: IPartnerChange,
    work: (partner: Partner, transaction: ITransaction) => Promise<IPartnerChangeNote>,
  ): Promise<void> {
    return this.change(change, work);
  }

  private change(
    { partnerId, expectedVersion, actorUserId }: IPartnerChange,
    work: (partner: Partner, transaction: ITransaction) => Promise<IPartnerChangeNote>,
    ownerUserId?: number,
  ): Promise<void> {
    return this.unitOfWork.run(async (transaction) => {
      const partner = await this.partners.lock({ id: partnerId }, transaction);
      if (!partner || (ownerUserId !== undefined && partner.props.userId !== ownerUserId))
        throw new NotFoundError('Seller application not found.');
      partner.assertVersion(expectedVersion);
      const { action, details } = await work(partner, transaction);
      await this.partners.save(partner, transaction);
      const { version } = partner.props;
      await this.partners.addEvent({ partnerId, actorUserId, action, details: { version, ...details } }, transaction);
    });
  }
}
