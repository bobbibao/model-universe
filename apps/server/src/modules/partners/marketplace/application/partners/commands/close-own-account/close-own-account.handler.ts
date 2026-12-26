import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { ListingRecorder } from '../../../listings/services/listing.recorder.js';
import { PartnerChanger } from '../../services/partner.changer.js';
import { SellerObligations } from '../../services/seller-obligations.js';
import { CloseOwnAccountCommand } from './close-own-account.command.js';

@CommandHandler(CloseOwnAccountCommand)
export class CloseOwnAccountHandler implements ICommandHandler<CloseOwnAccountCommand> {
  constructor(
    private readonly changer: PartnerChanger,
    private readonly obligations: SellerObligations,
    private readonly listings: ListingRecorder,
  ) {}

  execute({ change, reason }: CloseOwnAccountCommand): Promise<void> {
    const { actorUserId } = change;
    return this.changer.changeOwn(change, async (partner, transaction) => {
      partner.closeBySeller();
      const { id: partnerId } = partner.props;
      await this.obligations.assertNone(partnerId, transaction);
      const note = { action: 'seller_closed', details: { reason } };
      await this.listings.hidePublished(partnerId, { actorUserId, ...note }, transaction);
      return note;
    });
  }
}
