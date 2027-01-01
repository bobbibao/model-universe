import { ConfigService } from '@nestjs/config';
import { Tool } from '@nestjs/mcp';
import { z } from 'zod';
import type { Env } from '#platform/config/env.schema.js';
import { CategoriesService } from '../../../catalog/categories/index.js';
import { ConditionsFacade } from '../../../catalog/conditions/index.js';
import { StockFacade } from '../../../catalog/inventory/index.js';
import { ProductsFacade } from '../../../catalog/products/index.js';
import { type ISites, shopProductOf, shopProductPageOf } from './product.answers.js';
import {
  catalogChoicesAnswerSchema,
  type ListShopProductsDto,
  listShopProductsSchema,
  type ProductIdDto,
  productIdSchema,
  shopProductAnswerSchema,
  shopProductsAnswerSchema,
  stockHistoryAnswerSchema,
} from './product.schema.js';
import { ConnectedTools, readTool } from '../../api-bridge/index.js';

const PER_PAGE = 20;
const MAX_CORRECTIONS = 20;

/** The products as the admin site shows them, for the assistants of admins. */
@ConnectedTools()
export class ProductTools {
  private readonly sites: ISites;

  constructor(
    private readonly products: ProductsFacade,
    private readonly categories: CategoriesService,
    private readonly conditions: ConditionsFacade,
    private readonly stock: StockFacade,
    config: ConfigService<Env, true>,
  ) {
    this.sites = {
      shopUrl: config.get('SHOP_PUBLIC_URL', { infer: true }),
      adminUrl: config.get('ADMIN_PUBLIC_URL', { infer: true }),
    };
  }

  @Tool({
    name: 'list_shop_products',
    title: 'Search the products',
    description:
      `Finds products as the admin site shows them, drafts and archived ones too, ${PER_PAGE} to a page. For what is ` +
      'about to sell out, take the state "active" and sort by stock, ascending.',
    inputSchema: listShopProductsSchema,
    outputSchema: shopProductsAnswerSchema,
    ...readTool('products:read'),
  })
  async listShopProducts({
    text,
    categoryId,
    states,
    stock: stockLevels,
    sort: by,
    direction,
    page,
  }: ListShopProductsDto): Promise<z.input<typeof shopProductsAnswerSchema>> {
    const found = await this.products.listForStaff(
      { text, categoryId, states, stockLevels },
      { by, direction },
      { page, perPage: PER_PAGE },
    );
    return {
      ...{ page: found.page, perPage: found.perPage, total: found.total },
      products: found.items.map((product) => shopProductOf(product, this.sites)),
    };
  }

  @Tool({
    name: 'get_shop_product',
    title: 'Read a product',
    description:
      'One product with everything an admin may change: texts, pictures, condition, prices and stock, and the same ' +
      'model in its other conditions.',
    inputSchema: productIdSchema,
    outputSchema: shopProductAnswerSchema,
    ...readTool('products:read'),
  })
  async getShopProduct({ productId }: ProductIdDto): Promise<z.input<typeof shopProductAnswerSchema>> {
    return shopProductPageOf(await this.products.getForStaff(productId), this.sites);
  }

  @Tool({
    name: 'get_stock_history',
    title: 'Read the stock of a product',
    description: `How many there are and were sold, and the latest ${MAX_CORRECTIONS} corrections by hand.`,
    inputSchema: productIdSchema,
    outputSchema: stockHistoryAnswerSchema,
    ...readTool('products:read'),
  })
  async getStockHistory({ productId }: ProductIdDto): Promise<z.input<typeof stockHistoryAnswerSchema>> {
    const { name, stock, sold } = await this.products.getForStaff(productId);
    const corrections = await this.stock.listAdjustments(productId, MAX_CORRECTIONS);
    return {
      ...{ productId, name, stock, sold },
      // Notes are for colleagues and may name people.
      corrections: corrections.map(({ createdAt, stockBefore, stockAfter, reason }) => ({
        correctedAt: createdAt.toISOString(),
        ...{ stockBefore, stockAfter, reason },
      })),
    };
  }

  @Tool({
    name: 'list_catalog_choices',
    title: 'List categories, conditions, brands and scales',
    description: 'Every category and condition with its id, and the brands and scales of the products customers see.',
    inputSchema: z.object({}),
    outputSchema: catalogChoicesAnswerSchema,
    ...readTool('products:read'),
  })
  async listCatalogChoices(): Promise<z.input<typeof catalogChoicesAnswerSchema>> {
    const [categories, { brandNames, scales }, nodes] = await Promise.all([
      this.categories.listForAdmin(),
      this.products.listFilterChoices(),
      this.conditions.nodes(),
    ]);
    const choosable = [...nodes.values()].filter(({ isActive, selectable }) => isActive && selectable);
    return {
      categories: categories.map(({ id, name, slug, productCount }) => ({ id, name, slug, productCount })),
      ...{ brandNames: [...brandNames], scales: [...scales] },
      conditions: choosable.map(({ id, itemTypes }) => ({
        ...{ id, label: this.conditions.labelsOf([id], nodes).join(), appliesTo: [...itemTypes] },
      })),
    };
  }
}
