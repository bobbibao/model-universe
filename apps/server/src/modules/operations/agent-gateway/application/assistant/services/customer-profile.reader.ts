import { Inject, Injectable, Logger } from '@nestjs/common';
import { ProductsFacade } from '../../../../../catalog/products/index.js';
import { EngagementFacade } from '../../../../../customers/engagement/index.js';
import { LoyaltyFacade } from '../../../../../customers/loyalty/index.js';
import { ProfileFacade } from '../../../../../customers/profile/index.js';
import { OrdersFacade } from '../../../../../sales/orders/index.js';
import { ReturnsFacade } from '../../../../../sales/returns/index.js';
import { habitsOf } from '../../../domain/assistant/customer-habits.policy.js';
import { CUSTOMER_DATA, type CustomerData } from '../../../domain/settings/saved-setting.js';
import {
  CUSTOMER_MEMORY_REPOSITORY,
  type ICustomerMemoryRepository,
} from '../ports/customer-memory.repository.interface.js';

const LATEST_ORDERS = 3;
/** The agent shows its model at most as many of each. */
const MAX_LINES = 5;

/**
 * What the assistant may know about the customer who asks, read when they ask and only what an admin left switched on.
 * The names are those of the agent (`apps/agent-service`, domain/customer/memory.py), which filters it once more.
 */
@Injectable()
export class CustomerProfileReader {
  private readonly logger = new Logger(CustomerProfileReader.name);
  private readonly parts: Readonly<Record<CustomerData, (userId: number) => Promise<unknown>>> = {
    orders: async (userId) => {
      const { items } = await this.orders.listForCustomer(userId, { page: 1, perPage: LATEST_ORDERS });
      return items.map(({ id, status, totalVnd, createdAt, items: lines }) => ({
        ...{ id, status, total: totalVnd, createdAt },
        items: lines.map(({ productName, quantity }) => (quantity > 1 ? `${productName} ×${quantity}` : productName)),
      }));
    },
    wishlist: async (userId) => (await this.engagement.listWishlist(userId)).map(({ product }) => product.name),
    viewed: (userId) => this.engagement.listViewedNames(userId, MAX_LINES),
    points: (userId) => this.loyalty.availablePoints(userId),
    // Where it goes, without the name and the phone number of who receives it.
    addresses: async (userId) =>
      (await this.profiles.listAddresses(userId)).map(({ shipping: { address, ward, district, city } }) =>
        [address, ward, district, city].filter(Boolean).join(', '),
      ),
    reviews: async (userId) =>
      (await this.engagement.listOwnReviews(userId)).map(
        ({ productName, rating, title }) => `${productName}: ${rating}/5${title ? `, ${title}` : ''}`,
      ),
    returns: async (userId) => {
      const { items } = await this.returns.listOfCustomer(userId, { page: 1, perPage: MAX_LINES });
      return items.map(({ orderId, code, stage }) => `Order #${orderId}: ${code ?? 'no code yet'}, ${stage}`);
    },
    habits: (userId) => this.habits(userId),
    preferences: async (userId) =>
      (await this.memory.listFacts(userId)).map(({ kind, text, quote, learnedAt }) => ({
        ...{ kind, text, quote, learnedAt },
      })),
  };

  constructor(
    private readonly products: ProductsFacade,
    private readonly orders: OrdersFacade,
    private readonly returns: ReturnsFacade,
    private readonly engagement: EngagementFacade,
    private readonly loyalty: LoyaltyFacade,
    private readonly profiles: ProfileFacade,
    @Inject(CUSTOMER_MEMORY_REPOSITORY) private readonly memory: ICustomerMemoryRepository,
  ) {}

  /** A part that cannot be read is left out: the customer still gets an answer. */
  async read(userId: number, categories: Readonly<Record<CustomerData, boolean>>): Promise<object> {
    const parts = await Promise.all(
      CUSTOMER_DATA.filter((kind) => categories[kind]).map(async (kind): Promise<[string, unknown][]> => {
        try {
          const part = await this.parts[kind](userId);
          return [[kind, Array.isArray(part) && kind !== 'preferences' ? part.slice(0, MAX_LINES) : part]];
        } catch (error) {
          this.logger.error(error);
          return [];
        }
      }),
    );
    return Object.fromEntries(parts.flat());
  }

  private async habits(userId: number): Promise<ReturnType<typeof habitsOf>> {
    const bought = await this.orders.listBought(userId);
    const products = await this.products.findSaleItems(bought.map(({ productId }) => productId));
    return habitsOf(
      bought.flatMap(({ productId, quantity, unitPriceVnd, orderedAt }) => {
        const product = products.get(productId);
        if (!product) return [];
        const { name, brandName, itemType } = product;
        return [{ name, brandName, itemType, quantity, unitPriceVnd, orderedAt }];
      }),
    );
  }
}
