import { Inject, Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { type IOrder, type IOrderDelivery, OrdersFacade } from '../../../../orders/index.js';
import type { IShippingQuote } from '../../../domain/quotes/carrier-quote.js';
import { type IPackagePlan, withOrderItems } from '../../../domain/packing/package-plan.js';
import {
  type IPackagePlanRepository,
  type IStoredPlan,
  PACKAGE_PLAN_REPOSITORY,
} from '../ports/package-plan.repository.interface.js';

/** What the customer paid for; orders of before the packing plans have less of it, and those by hand nothing. */
export const quoteOf = ({ shippingQuote }: Pick<IOrderDelivery, 'shippingQuote'>): Partial<IShippingQuote> =>
  shippingQuote ?? {};

/** How an order is packed: first the way checkout quoted it, then the way staff changed it. */
@Injectable()
export class PackagePlans {
  constructor(
    @Inject(PACKAGE_PLAN_REPOSITORY) private readonly plans: IPackagePlanRepository,
    private readonly orders: OrdersFacade,
  ) {}

  /** The plan that counts, taken over from the checkout the first time. Hold the lock on the order. */
  async current(order: IOrder, transaction: ITransaction): Promise<IStoredPlan | null> {
    const [newest] = await this.plans.list(order.id, transaction);
    if (newest) return newest;
    const delivery = await this.orders.findDelivery(order.id, transaction);
    const { plan, feeVnd } = delivery ? quoteOf(delivery) : {};
    if (!plan) return null;
    return this.plans.add(
      order.id,
      {
        plan: withOrderItems(plan, lineIds(order)),
        alternatives: [],
        estimatedProductIds: [],
        chargedFeeVnd: feeVnd ?? order.shippingFeeVnd,
        createdByUserId: null,
        note: null,
      },
      transaction,
    );
  }

  /** The same without writing anything. */
  async peek(orderId: number, delivery: IOrderDelivery): Promise<IPackagePlan | null> {
    const [newest] = await this.plans.list(orderId);
    return newest?.plan ?? quoteOf(delivery).plan ?? null;
  }
}

/** In the order in which checkout quoted them. */
export const lineIds = ({ lines }: Pick<IOrder, 'lines'>): number[] =>
  lines.map(({ id }) => id).toSorted((a, b) => a - b);
