import { ConfigService } from '@nestjs/config';
import { Tool } from '@nestjs/mcp';
import { z } from 'zod';
import { NotFoundError } from '#common/domain/errors.js';
import type { Env } from '#platform/config/env.schema.js';
import { idSchema } from '#platform/http/request.schema.js';
import { type IOrderFigures, ORDER_STATUSES, OrdersFacade } from '../../../sales/orders/index.js';
import { ConnectedTools, readTool } from '../../api-bridge/index.js';

const PER_PAGE = 20;

const listOrdersSchema = z.object({
  statuses: z.array(z.enum(ORDER_STATUSES)).max(ORDER_STATUSES.length).optional().describe('Left out: all.'),
  productId: idSchema.optional().describe('Only orders with this product.'),
  placedAfter: z.iso
    .datetime({ offset: true })
    .optional()
    .describe('Such as "2026-12-29T00:00:00+07:00"; the shop is at +07:00.'),
  page: z.int().min(1).max(1000).default(1),
});
const getOrderSchema = z.object({ orderId: idSchema.describe('The number of the order.') });

const orderSchema = z.object({
  id: z.int().describe('The number of the order.'),
  url: z.url().describe('Its page on the admin site.'),
  status: z.enum(ORDER_STATUSES),
  paymentStatus: z.enum(['PENDING', 'PAID']),
  totalVnd: z.int(),
  placedAt: z.iso.datetime(),
  deliveredAt: z.iso.datetime().nullable(),
  lines: z.array(
    z.object({
      productId: z.int().nullable(),
      productName: z.string(),
      quantity: z.int(),
      unitPriceVnd: z.int(),
    }),
  ),
});
const ordersAnswerSchema = z.object({
  page: z.int(),
  perPage: z.int(),
  total: z.int().describe('Orders on all pages.'),
  orders: z.array(orderSchema),
});

/** Orders for the assistants of admins: figures and products, never who bought. */
@ConnectedTools()
export class OrderTools {
  private readonly adminUrl: string;

  constructor(
    private readonly orders: OrdersFacade,
    config: ConfigService<Env, true>,
  ) {
    this.adminUrl = config.get('ADMIN_PUBLIC_URL', { infer: true });
  }

  @Tool({
    name: 'list_orders',
    title: 'List orders',
    description:
      `The orders of the shop, the newest first, ${PER_PAGE} to a page: number, state, total and lines. Nothing about ` +
      'the customers is here, and no order can be found by one.',
    inputSchema: listOrdersSchema,
    outputSchema: ordersAnswerSchema,
    ...readTool('orders:read'),
  })
  async listOrders({
    page,
    placedAfter,
    ...filter
  }: z.output<typeof listOrdersSchema>): Promise<z.input<typeof ordersAnswerSchema>> {
    const { items, ...found } = await this.orders.listFigures(
      { ...filter, placedAfter: placedAfter === undefined ? undefined : new Date(placedAfter) },
      { page, perPage: PER_PAGE },
    );
    return { ...found, orders: items.map((order) => this.answerOf(order)) };
  }

  @Tool({
    name: 'get_order',
    title: 'Read an order',
    description: 'One order by its number: state, total and lines, without anything about the customer.',
    inputSchema: getOrderSchema,
    outputSchema: orderSchema,
    ...readTool('orders:read'),
  })
  async getOrder({ orderId }: z.output<typeof getOrderSchema>): Promise<z.input<typeof orderSchema>> {
    const order = await this.orders.findFigures(orderId);
    if (!order) throw new NotFoundError('The order was not found.');
    return this.answerOf(order);
  }

  private answerOf({ createdAt, deliveredAt, lines, ...order }: IOrderFigures): z.input<typeof orderSchema> {
    return {
      ...order,
      url: `${this.adminUrl}/admin/orders/${order.id}`,
      placedAt: createdAt.toISOString(),
      deliveredAt: deliveredAt?.toISOString() ?? null,
      lines: [...lines],
    };
  }
}
