import { Inject, Injectable } from '@nestjs/common';
import { InvalidRequestError, UnauthorizedError } from '#common/domain/errors.js';
import { CategoriesService } from '../../../../../catalog/categories/index.js';
import { ProductsFacade } from '../../../../../catalog/products/index.js';
import { EngagementFacade } from '../../../../../customers/engagement/index.js';
import { CheckoutFacade } from '../../../../../sales/checkout/index.js';
import { OrdersFacade } from '../../../../../sales/orders/index.js';
import { ReturnsFacade } from '../../../../../sales/returns/index.js';
import { cartFacts, type KnownProduct, orderFacts, returnFacts } from '../../actions/agent-facts.js';
import { ASSISTANT_TEXTS } from '../assistant-texts.js';
import type { CustomerRead } from '../customer-action.schema.js';
import type { ICustomerQuestion } from '../queries/answer-customer/answer-customer.query.js';
import { productPath } from '../../../domain/assistant/customer-path.js';
import { wordsToFind } from '../../../domain/assistant/search-words.policy.js';

type ProductSearch = Parameters<ProductsFacade['listForCustomers']>[0];

const PER_PAGE = 8;
const ORDERS_PER_PAGE = 5;
const ASSEMBLY_STATES_OF = { built: ['assembled', 'painted'], unbuilt: ['unassembled'] } as const;
// Whom to ask, and what nobody has decided, belong to every answer about the rules of the shop.
const ALWAYS_TOLD: readonly string[] = ['contact', 'contactUrl', 'unknown'];

/** What the shop promises, as facts. */
export const STORE_POLICIES = Symbol('STORE_POLICIES');

export interface IReading {
  /** For the agent. A product is only named by its id: its facts are in the catalog of the request. */
  readonly data: object;
  readonly products?: readonly KnownProduct[];
  /** The page that shows the same; products have their own. */
  readonly source?: { readonly label: string; readonly path: string };
}

const idOf = (id: number | undefined): number => {
  if (id === undefined) throw new InvalidRequestError('The id is missing or not valid.');
  return id;
};
/** Always the session, never an id the model chose. */
const signedIn = (userId: number | null): number => {
  if (userId === null) throw new UnauthorizedError('The customer has to sign in for this.');
  return userId;
};

/** Reads the shop for the assistant: what everybody sees, and of private data only that of the customer who asks. */
@Injectable()
export class CustomerReader {
  constructor(
    private readonly products: ProductsFacade,
    private readonly categories: CategoriesService,
    private readonly checkout: CheckoutFacade,
    private readonly orders: OrdersFacade,
    private readonly returns: ReturnsFacade,
    private readonly engagement: EngagementFacade,
    @Inject(STORE_POLICIES) private readonly readPolicies: () => Promise<object>,
  ) {}

  async read(
    read: CustomerRead,
    customerUserId: number | null,
    { cart, locale }: Pick<ICustomerQuestion, 'cart' | 'locale'>,
  ): Promise<IReading> {
    const texts = ASSISTANT_TEXTS[locale];
    const ofOrders = { label: texts.orders, path: '/order-history' };
    switch (read.kind) {
      case 'search_products':
        return this.search(read);
      case 'product_details': {
        const product = await this.products.getForCustomers(idOf(read.productId));
        return { data: { productId: product.id }, products: [product] };
      }
      case 'product_reviews': {
        const productId = idOf(read.productId);
        const { items, total, ratingCounts } = await this.engagement.listReviews(productId, {
          page: read.page,
          perPage: PER_PAGE,
        });
        const reviews = items.map(({ rating, title, content, tags, author, createdAt }) => ({
          ...{ rating, title, content, tags, author, createdAt },
        }));
        return {
          data: { count: total, page: read.page, ratingCounts, reviews },
          source: { label: texts.reviews.replace('{id}', String(productId)), path: productPath(productId) },
        };
      }
      case 'catalog_filters':
        return { data: await this.filters() };
      case 'store_policies':
        return { data: await this.policiesAbout(read.topics), source: { label: texts.policies, path: '/contact' } };
      case 'cart_quote':
        return { data: cartFacts(await this.checkout.quote(cart, customerUserId)) };
      case 'my_orders': {
        const page = { page: read.page, perPage: ORDERS_PER_PAGE };
        const { items, total } = await this.orders.listForCustomer(signedIn(customerUserId), page);
        return { data: { count: total, orders: items.map(orderFacts) }, source: ofOrders };
      }
      case 'my_order': {
        const order = await this.orders.getForCustomer(idOf(read.orderId), signedIn(customerUserId));
        return { data: orderFacts(order), source: ofOrders };
      }
      case 'return_options': {
        const [orderId, userId] = [idOf(read.orderId), signedIn(customerUserId)];
        const [options, order] = await Promise.all([
          this.returns.getOptions(orderId, userId),
          this.orders.getForCustomer(orderId, userId),
        ]);
        return { data: returnFacts(options, order), source: ofOrders };
      }
      case 'my_wishlist': {
        const items = await this.engagement.listWishlist(signedIn(customerUserId));
        return {
          data: items.map(({ id, productId, createdAt, isAvailable, product }) => ({
            ...{ id, productId, createdAt, available: isAvailable },
            product: { name: product.name, salePrice: product.salePriceVnd, stock: product.stock },
          })),
          source: { label: texts.wishlist, path: '/wishlist' },
        };
      }
      case 'review_eligibility': {
        // The model can take the id of an order for one of a product: that is "not found", not "never bought".
        const { id, name } = await this.products.getForCustomers(idOf(read.productId));
        const eligibility = await this.engagement.reviewEligibility(signedIn(customerUserId), id);
        return { data: { productId: id, productName: name, ...eligibility } };
      }
    }
  }

  private async search(read: CustomerRead): Promise<IReading> {
    const { q, category, brand, scale, condition, channel, minPrice, maxPrice, inStock: isInStock, page, sort } = read;
    const isItemType = condition === 'new' || condition === 'preowned';
    const filter: ProductSearch = {
      text: wordsToFind(q, condition !== undefined),
      categorySlug: category,
      brandNames: brand ? [brand] : [],
      scales: scale ? [scale] : [],
      itemTypes: isItemType ? [condition] : [],
      conditionTypes: condition && !isItemType ? [condition] : [],
      assemblyStates: read.assembled === undefined ? [] : ASSEMBLY_STATES_OF[read.assembled ? 'built' : 'unbuilt'],
      salesChannel: channel,
      minListPriceVnd: minPrice,
      maxListPriceVnd: maxPrice,
      // `false` is no wish for what is sold out.
      isInStock: isInStock ? true : undefined,
    };
    const list = (wanted: ProductSearch) => this.products.listForCustomers(wanted, { page, perPage: PER_PAGE }, sort);
    let { items, total } = await list(filter);
    // Asked for by name and sold out is not the same as not sold here.
    if (total === 0 && isInStock) ({ items, total } = await list({ ...filter, isInStock: undefined }));
    // The cheapest or the newest may all be sold out; the agent would say that there is nothing to buy.
    const hasOnlySoldOut = items.length > 0 && items.every(({ stock }) => stock <= 0);
    const { items: available } = hasOnlySoldOut ? await list({ ...filter, isInStock: true }) : { items: [] };
    const products = [...available, ...items].slice(0, PER_PAGE);
    if (total === 0 && filter.text !== undefined) return this.offerOthers(filter, sort);
    return { data: { count: total, page, productIds: products.map(({ id }) => id) }, products };
  }

  /** Only what was asked for: an answer about returns may not take a number of another rule. */
  private async policiesAbout(topics: readonly string[] = []): Promise<object> {
    const policies = await this.readPolicies();
    const about = Object.entries(policies).filter(([name]) => topics.includes(name));
    if (about.length === 0) return policies;
    const always = Object.entries(policies).filter(([name]) => ALWAYS_TOLD.includes(name));
    const told = Object.fromEntries([...about, ...always]);
    // So "nothing is known" is not said about a rule that was only not read.
    return { ...told, notReadYet: Object.keys(policies).filter((name) => name !== 'facts' && !(name in told)) };
  }

  /** Without them the assistant would tell somebody who asked for "a cool one" that the shop has nothing. */
  private async offerOthers({ text, ...filter }: ProductSearch, sort: CustomerRead['sort']): Promise<IReading> {
    const inStock = { ...filter, isInStock: true };
    const { items } = await this.products.listForCustomers(inStock, { page: 1, perPage: PER_PAGE }, sort);
    const note = `Nothing matches "${text ?? ''}". These are other models in stock, not what was asked for.`;
    return { data: { count: 0, page: 1, note, productIds: items.map(({ id }) => id) }, products: items };
  }

  private async filters(): Promise<object> {
    const [categories, choices] = await Promise.all([this.categories.listPublic(), this.products.listFilterChoices()]);
    const { brandNames, scales, minListPriceVnd, maxListPriceVnd } = choices;
    return {
      brands: brandNames,
      scales,
      priceRange: { min: minListPriceVnd, max: maxListPriceVnd },
      categories: categories.map(({ name, slug, productCount }) => ({ name, slug, productCount })),
    };
  }
}
