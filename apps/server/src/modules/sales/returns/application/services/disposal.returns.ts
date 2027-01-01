import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { type ISaleReturns, TradeInFacade } from '../../../../partners/trade-in/index.js';
import { type IReturnRepository, RETURN_REPOSITORY } from '../ports/return.repository.interface.js';
import { type ISaleRefundRepository, SALE_REFUND_REPOSITORY } from '../ports/sale-refund.repository.interface.js';

/** Tells trade-in what came back of the order a pawned unit was sold in. */
@Injectable()
export class DisposalReturns implements ISaleReturns, OnModuleInit {
  constructor(
    @Inject(RETURN_REPOSITORY) private readonly returns: IReturnRepository,
    @Inject(SALE_REFUND_REPOSITORY) private readonly refunds: ISaleRefundRepository,
    private readonly tradeIn: TradeInFacade,
  ) {}

  onModuleInit(): void {
    this.tradeIn.registerReturns(this);
  }

  async findOfOrder(orderId: number, transaction?: ITransaction): ReturnType<ISaleReturns['findOfOrder']> {
    const requests = await this.returns.listOfOrder(orderId, transaction);
    const refunds = await this.refunds.listOfOrder(orderId, transaction);
    return {
      // The shop and the customer have not finished with it.
      hasOpenReturn: requests.some(
        ({ props: { status, resolutionStatus } }) => status !== 'REJECTED' && resolutionStatus !== 'resolved',
      ),
      refunds: refunds.map(({ id, merchandiseVnd, lineRefunds }) => ({ id, merchandiseVnd, lines: lineRefunds })),
    };
  }
}
