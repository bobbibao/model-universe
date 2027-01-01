import { Injectable, UseFilters, UseInterceptors } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Tool } from '@nestjs/mcp';
import { Public } from '#platform/auth/access.decorator.js';
import type { Env } from '#platform/config/env.schema.js';
import { CategoriesService } from '../../../catalog/categories/index.js';
import { ProductsFacade } from '../../../catalog/products/index.js';
import { McpExceptionFilter } from '../http/mcp-exception.filter.js';
import { McpUsageInterceptor } from '../http/mcp-usage.interceptor.js';
import { productAnswerOf, unitAnswerOf } from './product-answer.js';
import { LoyaltyFacade } from '../../../customers/loyalty/index.js';
import {
  type GetProductDto,
  getProductSchema,
  productAnswerSchema,
  productFiltersAnswerSchema,
  productsAnswerSchema,
  type SearchProductsDto,
  searchProductsSchema,
  storePoliciesAnswerSchema,
} from './shop-tools.schema.js';
import { storePoliciesOf } from './store-policies.js';

/** As many as the shop's own assistant reads at once. */
const PER_PAGE = 8;
/** What a tool that changes nothing says of itself. ChatGPT wants all three said, whatever follows from the first. */
export const READ_ONLY = { readOnlyHint: true, destructiveHint: false, openWorldHint: false } as const;

/** What anybody's assistant may ask the shop: what its site shows every visitor. Nothing here writes or knows a customer. */
@Injectable()
@Public()
@UseInterceptors(McpUsageInterceptor)
@UseFilters(McpExceptionFilter)
export class ShopTools {
  private readonly shopUrl: string;
  private readonly paymentLinkMinutes: number;

  constructor(
    private readonly products: ProductsFacade,
    private readonly categories: CategoriesService,
    private readonly loyalty: LoyaltyFacade,
    config: ConfigService<Env, true>,
  ) {
    this.shopUrl = config.get('SHOP_PUBLIC_URL', { infer: true });
    this.paymentLinkMinutes = config.get('PAYOS_LINK_MINUTES', { infer: true });
  }

  @Tool({
    name: 'search_products',
    title: 'Search products',
    description: `Finds model kits the shop sells, with their price and stock of this moment, ${PER_PAGE} to a page.`,
    inputSchema: searchProductsSchema,
    outputSchema: productsAnswerSchema,
    annotations: READ_ONLY,
  })
  async searchProducts({ text, category, brandName, scale, condition, sort, page, ...filter }: SearchProductsDto) {
    const search = {
      ...filter,
      text,
      categorySlug: category,
      brandNames: brandName ? [brandName] : [],
      scales: scale ? [scale] : [],
      itemTypes: condition ? [condition] : [],
    };
    const { items, ...found } = await this.products.listForCustomers(search, { page, perPage: PER_PAGE }, sort);
    return { ...found, products: items.map((product) => productAnswerOf(product, this.shopUrl)) };
  }

  @Tool({
    name: 'get_product',
    title: 'Read a product',
    description:
      'One product in full: price and stock of this moment, condition, accessories, defects, description, and the same ' +
      'model in its other conditions.',
    inputSchema: getProductSchema,
    outputSchema: productAnswerSchema,
    annotations: READ_ONLY,
  })
  async getProduct({ product }: GetProductDto) {
    const found = await this.products.getForCustomers(product);
    const { description, descriptionVi, descriptionEn, weight, dimensions, products } = found;
    return {
      ...unitAnswerOf(found, this.shopUrl),
      description: descriptionVi ?? description,
      ...{ descriptionEn, weight, dimensions },
      otherConditions: products.filter(({ id }) => id !== found.id).map((unit) => unitAnswerOf(unit, this.shopUrl)),
    };
  }

  @Tool({
    name: 'list_product_filters',
    title: 'List categories, brands and scales',
    description: 'The categories, brands, scales and prices search_products can filter by.',
    outputSchema: productFiltersAnswerSchema,
    annotations: READ_ONLY,
  })
  async listProductFilters() {
    const [categories, { brandNames, scales, minListPriceVnd, maxListPriceVnd }] = await Promise.all([
      this.categories.listPublic(),
      this.products.listFilterChoices(),
    ]);
    return {
      categories: categories.map(({ name, slug, productCount }) => ({ name, slug, productCount })),
      ...{ brandNames, scales, minListPriceVnd, maxListPriceVnd },
    };
  }

  @Tool({
    name: 'get_store_policies',
    title: 'Read the policies of the shop',
    description: 'How the shop handles payment, deposits, shipping, cancellations, returns and reviews.',
    outputSchema: storePoliciesAnswerSchema,
    annotations: READ_ONLY,
  })
  async getStorePolicies() {
    return storePoliciesOf({
      shopUrl: this.shopUrl,
      paymentLinkMinutes: this.paymentLinkMinutes,
      freeShipping: await this.loyalty.listFreeShipping(),
    });
  }
}
