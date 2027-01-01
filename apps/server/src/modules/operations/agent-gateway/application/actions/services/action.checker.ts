import { Injectable, Logger } from '@nestjs/common';
import { DomainError } from '#common/domain/domain.error.js';
import { type IProductCard, ProductsFacade } from '../../../../../catalog/products/index.js';
import { EngagementFacade } from '../../../../../customers/engagement/index.js';
import { OrdersFacade } from '../../../../../sales/orders/index.js';
import { ReturnsFacade } from '../../../../../sales/returns/index.js';
import { cardOf } from '../agent-facts.js';
import { type CustomerAction, customerActionSchema, withoutNulls } from '../../assistant/customer-action.schema.js';

interface IReturnableLine {
  readonly orderItemId: number;
  readonly name: string;
  readonly maxQuantity: number;
}

/** A proposal that fits what the shop knows, with what its card shows. */
export type CheckedAction = CustomerAction & {
  readonly product?: IProductCard;
  readonly orderTotalVnd?: number;
  readonly returnLines?: readonly IReturnableLine[];
};

/** Nobody is offered an action the shop would refuse, or one about something that is not theirs. */
@Injectable()
export class ActionChecker {
  private readonly logger = new Logger(ActionChecker.name);

  constructor(
    private readonly products: ProductsFacade,
    private readonly orders: OrdersFacade,
    private readonly returns: ReturnsFacade,
    private readonly engagement: EngagementFacade,
  ) {}

  /** `null` for a proposal that must not reach the customer. */
  async check(proposal: unknown, customerUserId: number | null): Promise<CheckedAction | null> {
    const { data: action } = customerActionSchema.safeParse(withoutNulls(proposal));
    if (!action) return null;
    try {
      return await this.complete(action, customerUserId);
    } catch (error) {
      if (!(error instanceof DomainError)) this.logger.error(error);
      return null;
    }
  }

  private async complete(action: CustomerAction, userId: number | null): Promise<CheckedAction | null> {
    switch (action.kind) {
      case 'cart_add':
      case 'cart_update':
      case 'wishlist_add':
        return { ...action, product: cardOf(await this.products.getForCustomers(action.productId)) };
      case 'review': {
        const product = await this.products.getForCustomers(action.productId);
        const isAllowed = userId !== null && (await this.engagement.reviewEligibility(userId, product.id)).canReview;
        return isAllowed ? { ...action, product: cardOf(product) } : null;
      }
      case 'wishlist_remove': {
        const items = userId === null ? [] : await this.engagement.listWishlist(userId);
        return items.some(({ id }) => id === action.wishlistItemId) ? action : null;
      }
      case 'cancel_order': {
        if (userId === null) return null;
        const { status, totalVnd } = await this.orders.getForCustomer(action.orderId, userId);
        return status === 'PROCESSING' ? { ...action, orderTotalVnd: totalVnd } : null;
      }
      case 'return_request':
        return userId === null ? null : this.completeReturn(action, userId);
      default:
        return action;
    }
  }

  private async completeReturn(
    action: Extract<CustomerAction, { kind: 'return_request' }>,
    userId: number,
  ): Promise<CheckedAction | null> {
    const { items, totalVnd } = await this.orders.getForCustomer(action.orderId, userId);
    const { refusal, lines } = await this.returns.getOptions(action.orderId, userId);
    const names = new Map(items.map(({ id, productName }) => [id, productName]));
    const returnLines = lines.flatMap(({ orderItemId, returnable }) => {
      const name = names.get(orderItemId);
      return name !== undefined && returnable > 0 ? [{ orderItemId, name, maxQuantity: returnable }] : [];
    });
    const isReturnable = action.returnItems.every(({ orderItemId, quantity }) =>
      returnLines.some((line) => line.orderItemId === orderItemId && quantity <= line.maxQuantity),
    );
    return refusal === null && isReturnable ? { ...action, orderTotalVnd: totalVnd, returnLines } : null;
  }
}
