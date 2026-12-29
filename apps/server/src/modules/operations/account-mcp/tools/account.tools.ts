import type { CallToolResult } from '@modelcontextprotocol/server';
import { ConfigService } from '@nestjs/config';
import { type McpContext, Tool } from '@nestjs/mcp';
import { z } from 'zod';
import type { Env } from '#platform/config/env.schema.js';
import { idSchema } from '#platform/http/request.schema.js';
import {
  ApplicationChangesService,
  connectedApplication,
  ConnectedTools,
  type OperationAnswer,
  OperationCatalogue,
  OperationRunner,
  preparedAnswer,
  readTool,
  toolAnswer,
} from '../../api-bridge/index.js';

const PER_PAGE = 10;
/** Where customers see their orders and give goods back. */
const ORDERS_PAGE = '/vi/order-history';

const listOrdersSchema = z.object({ page: z.int().min(1).max(1000).default(1) });
const orderSchema = z.object({ orderId: idSchema.describe('The number of the order, from my_orders.') });
const spendPointsSchema = z.object({
  rewardKey: z.string().max(100).describe('What to get: the key of a reward or gift from my_points.'),
});

/** What customers do most. Everything runs as the route of the site that does it. */
@ConnectedTools()
export class AccountTools {
  private readonly ordersUrl: string;

  constructor(
    private readonly catalogue: OperationCatalogue,
    private readonly runner: OperationRunner,
    private readonly changes: ApplicationChangesService,
    config: ConfigService<Env, true>,
  ) {
    this.ordersUrl = config.get('SHOP_PUBLIC_URL', { infer: true }) + ORDERS_PAGE;
  }

  @Tool({
    name: 'my_orders',
    title: 'List my orders',
    description: `The orders of the person, the newest first, ${PER_PAGE} to a page: state, payment, total and products.`,
    inputSchema: listOrdersSchema,
    ...readTool('my-orders:read'),
  })
  myOrders({ page }: z.output<typeof listOrdersSchema>, context: McpContext): Promise<CallToolResult> {
    return this.show(context, { orders: ['Order.list', { page, perPage: PER_PAGE }] });
  }

  @Tool({
    name: 'follow_order',
    title: 'Follow an order',
    description: 'One order of the person in full, with where its parcels are.',
    inputSchema: orderSchema,
    ...readTool('my-orders:read'),
  })
  followOrder({ orderId }: z.output<typeof orderSchema>, context: McpContext): Promise<CallToolResult> {
    return this.show(context, { order: ['Order.get', { orderId }], parcels: ['OwnShipment.list', { orderId }] });
  }

  @Tool({
    name: 'return_order',
    title: 'Give goods back',
    description:
      'What of an order can go back until when, and how its returns stand. A new return needs a video of opening the ' +
      'parcel, so the person sends it on the page this names; an offer of the shop for a return is there too.',
    inputSchema: orderSchema,
    ...readTool('my-orders:read'),
  })
  returnOrder({ orderId }: z.output<typeof orderSchema>, context: McpContext): Promise<CallToolResult> {
    return this.show(context, { options: ['Return.options', { orderId }] }, { page: this.ordersUrl });
  }

  @Tool({
    name: 'my_points',
    title: 'Look at my points and vouchers',
    description: 'The points and tier of the person, what they can get for points, and the vouchers they can use.',
    inputSchema: z.object({}),
    ...readTool('my-points:read'),
  })
  myPoints(_input: object, context: McpContext): Promise<CallToolResult> {
    return this.show(context, { membership: ['Membership.get', {}], vouchers: ['Vouchers.wallet', {}] });
  }

  @Tool({
    name: 'spend_points',
    title: 'Prepare to spend points',
    description:
      'Prepares to exchange points for a reward or gift. It changes nothing: it answers what will happen and a ' +
      'changeId for confirm_change.',
    inputSchema: spendPointsSchema,
    ...readTool('my-points:write'),
  })
  async spendPoints(
    { rewardKey }: z.output<typeof spendPointsSchema>,
    { authInfo }: McpContext,
  ): Promise<CallToolResult> {
    return preparedAnswer(
      await this.changes.prepare('Membership.redeem', { rewardKey }, connectedApplication(authInfo)),
    );
  }

  /** Several reads of the site in one answer; the first refusal is the answer when there is one. */
  private async show(
    { authInfo, signal }: McpContext,
    reads: Readonly<Record<string, readonly [operation: string, input: Readonly<Record<string, unknown>>]>>,
    more: Readonly<Record<string, unknown>> = {},
  ): Promise<CallToolResult> {
    const application = connectedApplication(authInfo);
    const parts: Record<string, unknown> = { ...more };
    const answers = await Promise.all(
      Object.entries(reads).map(async ([name, [id, input]]): Promise<readonly [string, OperationAnswer]> => [
        name,
        await this.runner.run(this.catalogue.get(id, application.audience), input, application, { signal }),
      ]),
    );
    for (const [name, answered] of answers) {
      if (!('answer' in answered)) return toolAnswer(answered);
      parts[name] = answered.answer;
    }
    return toolAnswer({ answer: parts, isHidden: false });
  }
}
