import { Inject, Injectable } from '@nestjs/common';
import { type IUnitOfWork, UNIT_OF_WORK } from '../../../../../common/application/unit-of-work.interface.js';
import type { PaymentLink } from '../../domain/payment-link.js';
import { type IPaymentLinkRepository, PAYMENT_LINK_REPOSITORY } from '../ports/payment-link.repository.interface.js';

/** Changes a stored link on its locked, current row, so that no change overwrites a payment that just arrived. */
@Injectable()
export class PaymentLinkUpdater {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(PAYMENT_LINK_REPOSITORY) private readonly links: IPaymentLinkRepository,
  ) {}

  update(id: number, change: (link: PaymentLink) => void): Promise<PaymentLink> {
    return this.unitOfWork.run(async (transaction) => {
      const link = await this.links.lockById(id, transaction);
      if (!link) throw new Error(`Payment link ${id} does not exist.`);
      change(link);
      await this.links.save(link, transaction);
      return link;
    });
  }
}
