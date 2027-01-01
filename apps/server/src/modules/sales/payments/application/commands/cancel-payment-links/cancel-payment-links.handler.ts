import { Inject, Logger } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { OPEN_LINK_STATUSES } from '../../../domain/payment-link.entity.js';
import { PaymentLinkUpdater } from '../../services/payment-link.updater.js';
import { type IPaymentGateway, PAYMENT_GATEWAY } from '../../ports/payment-gateway.interface.js';
import { type IPaymentLinkRepository, PAYMENT_LINK_REPOSITORY } from '../../ports/payment-link.repository.interface.js';
import { CancelPaymentLinksCommand } from './cancel-payment-links.command.js';

@CommandHandler(CancelPaymentLinksCommand)
export class CancelPaymentLinksHandler implements ICommandHandler<CancelPaymentLinksCommand> {
  private readonly logger = new Logger(CancelPaymentLinksHandler.name);

  constructor(
    @Inject(PAYMENT_GATEWAY) private readonly gateway: IPaymentGateway,
    @Inject(PAYMENT_LINK_REPOSITORY) private readonly links: IPaymentLinkRepository,
    private readonly updater: PaymentLinkUpdater,
  ) {}

  async execute({ payable, reason }: CancelPaymentLinksCommand): Promise<void> {
    for (const { props } of await this.links.listByStatus(payable, OPEN_LINK_STATUSES)) {
      await this.cancelAtProvider(props.providerOrderCode, reason);
      await this.updater.update(props.id, (link) => {
        link.close('CANCELLED');
      });
    }
  }

  /** Best effort: the link expires by itself, and money that still arrives is reported to staff. */
  private async cancelAtProvider(providerOrderCode: number, reason: string): Promise<void> {
    try {
      await this.gateway.cancelLink(providerOrderCode, reason);
    } catch (error) {
      this.logger.warn({ err: error, providerOrderCode }, 'Payment link not cancelled at the provider');
    }
  }
}
