import { randomUUID } from 'node:crypto';
import type { CallToolResult } from '@modelcontextprotocol/server';
import { PAYMENT_PLANS } from '@mu/domain';
import { type McpContext, Tool } from '@nestjs/mcp';
import { z } from 'zod';
import { InvalidRequestError, NotFoundError } from '#common/domain/errors.js';
import { idSchema } from '#platform/http/request.schema.js';
import {
  ApplicationChangesService,
  connectedApplication,
  ConnectedTools,
  OperationCatalogue,
  OperationRunner,
  outcomeAnswer,
  preparedAnswer,
  readTool,
  toolAnswer,
} from '../../api-bridge/index.js';
import { BagPricer, type IPricedBag } from '../services/bag.pricer.js';
import { type Bag, bagSchema, type SavedAddress } from '../services/bag.schema.js';
import { checkoutStep, orderPaymentStep, placeStep } from './next-steps.js';

const contactSchema = z.object({ recipientName: z.string().trim().min(1).max(255), phone: z.string().max(20) });
const orderSchema = bagSchema.extend({
  paymentPlan: z
    .enum(PAYMENT_PLANS)
    .describe('"full": everything now. "deposit": a deposit now and the rest in cash when the goods come.'),
  contact: contactSchema.optional().describe('Who takes the goods. Needed for a visit; else the one of the address.'),
  note: z.string().trim().max(500).optional().describe('For the shop and the carrier.'),
});
const paySchema = z.object({
  checkoutId: idSchema.optional().describe('The id that confirm_change answered for a new order.'),
  orderId: idSchema.optional().describe('The number of an order from my_orders that still needs money.'),
});
const paymentSchema = z.looseObject({
  onlinePayment: z.boolean(),
  paid: z.boolean(),
  upfrontDueVnd: z.int(),
  link: z.unknown(),
});

const checkoutsSchema = z.array(z.looseObject({ status: z.string(), underpaid: z.unknown() }));

const placeOf = ({ id, label, shipping }: SavedAddress) => ({ addressId: id, label, ...shipping });

/** The bag for the person, without what only the shop needs. */
const shownBag = ({ quote, address, delivery, vouchers, shownTotalVnd, depositVnd }: IPricedBag) => ({
  products: quote.lines.map(({ product, ...line }) => ({ ...line, ...product })),
  goodsVnd: quote.subtotalVnd,
  discountVnd: quote.discountVnd,
  couponCode: quote.couponCode,
  shippingFeeVnd: delivery?.feeVnd ?? null,
  shippingDiscountVnd: quote.shippingDiscountVnd,
  freeshipCode: quote.freeshipCode,
  totalVnd: shownTotalVnd,
  ...{ depositVnd, earnedPoints: quote.earnedPoints, canBeOrdered: !quote.hasIssues },
  address: address && placeOf(address),
  carrier: delivery?.carrier ?? null,
  vouchers,
});

/** The order as the site sends it. */
const orderOf = (
  { items, visit, paymentPlan, contact, note = '' }: z.output<typeof orderSchema>,
  { quote, address, shownTotalVnd }: IPricedBag,
) => {
  const place = address?.shipping ?? { address: '', city: '' };
  return {
    ...{ items, paymentPlan, couponCode: quote.couponCode, freeshipCode: quote.freeshipCode },
    ...{ expectedTotalVnd: shownTotalVnd, quoteId: quote.quote?.id ?? null },
    fulfillmentMethod: address ? 'COURIER_COD' : 'DIRECT_MEETING',
    ...{ deliveryAddress: address?.delivery ?? null, meeting: visit ?? null },
    shipping: { ...place, ...contact, note },
  };
};

/** From a bag to an order that is paid. Everything runs as the routes of the site that do it. */
@ConnectedTools()
export class CheckoutTools {
  constructor(
    private readonly bags: BagPricer,
    private readonly catalogue: OperationCatalogue,
    private readonly runner: OperationRunner,
    private readonly changes: ApplicationChangesService,
  ) {}

  @Tool({
    name: 'price_cart',
    title: 'Price a cart',
    description:
      'What these products cost the person now: their prices and stock, the delivery to an address of theirs, the ' +
      'vouchers that save the most, the total and the deposit. A code that does not fit is left out, and vouchers says ' +
      'why. Without an address and a visit it lists the addresses ' +
      'to choose from. Nothing is kept: give the whole cart each time.',
    inputSchema: bagSchema,
    ...readTool('my-orders:read', 'my-account:read', 'my-points:read'),
  })
  async priceCart(bag: Bag, { authInfo }: McpContext): Promise<CallToolResult> {
    const by = connectedApplication(authInfo);
    const cart = shownBag(await this.bags.price(bag, by));
    if (bag.addressId !== undefined || bag.visit) return toolAnswer({ answer: cart, isHidden: false });
    const addresses = (await this.bags.addresses(by)).map(placeOf);
    return toolAnswer({ answer: { ...cart, addresses, whatNow: placeStep(addresses.length) }, isHidden: false });
  }

  @Tool({
    name: 'prepare_order',
    title: 'Prepare an order',
    description:
      'Prices the cart again and prepares the order. It orders nothing: it answers what the person gets, where, for ' +
      'how much and what they pay now, and a changeId for confirm_change. That then keeps the goods for a short time ' +
      'and answers the link and the QR code to pay.',
    inputSchema: orderSchema,
    ...readTool('my-orders:write', 'my-account:read', 'my-points:read'),
  })
  async prepareOrder(order: z.output<typeof orderSchema>, { authInfo }: McpContext): Promise<CallToolResult> {
    const by = connectedApplication(authInfo);
    if (order.addressId === undefined && !order.visit)
      throw new InvalidRequestError('Ask the person where the goods go: an address of price_cart, or a visit.');
    if (order.visit && !order.contact)
      throw new InvalidRequestError('Ask the person for the name and phone number of who comes to the shop.');
    const bag = await this.bags.price(order, by);
    if (bag.quote.hasIssues)
      return toolAnswer({ answer: { ...shownBag(bag), problem: 'Some products cannot be ordered.' }, isHidden: false });
    const operation = bag.quote.isOnlinePayment ? 'Checkout.open' : 'Checkout.placeOrder';
    const prepared = await this.changes.prepare(operation, orderOf(order, bag), by);
    const payNowVnd = order.paymentPlan === 'full' ? bag.shownTotalVnd : bag.depositVnd;
    return preparedAnswer(prepared, { order: { ...shownBag(bag), payNowVnd } });
  }

  @Tool({
    name: 'pay_order',
    title: 'Pay, and see whether the money came',
    description:
      'The payment of an order or of a checkout of the person: the link and the QR code of payOS as long as money is ' +
      'due, and whether it came. Without a number it takes the checkout that waits for its money. Only the shop says ' +
      'that something is paid: call it again after the person paid, and never take their word or a picture for it.',
    inputSchema: paySchema,
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    scopes: ['my-orders:write'],
  })
  async payOrder(
    { checkoutId, orderId }: z.output<typeof paySchema>,
    { authInfo, signal }: McpContext,
  ): Promise<CallToolResult> {
    const by = connectedApplication(authInfo);
    const read = (id: string, input: Readonly<Record<string, unknown>>) =>
      this.runner.run(this.catalogue.get(id, by.audience), input, by, { signal });
    if (orderId !== undefined) {
      const status = await read('OrderPayment.status', { orderId });
      if (!('answer' in status)) return toolAnswer(status);
      const payment = paymentSchema.parse(status.answer);
      const answer = { orderId, ...payment, whatNow: orderPaymentStep(orderId, payment) };
      const isLinkMissing = payment.onlinePayment && !payment.paid && !payment.link && payment.upfrontDueVnd > 0;
      if (!isLinkMissing) return toolAnswer({ ...status, answer });
      // The one before ran out, or the order was made without one.
      const opened = await this.changes.doAtOnce('OrderPayment.createLink', { orderId }, randomUUID(), by);
      return opened.isDone
        ? toolAnswer({ ...status, answer: { ...answer, link: opened.answer } })
        : outcomeAnswer(opened);
    }
    const found =
      checkoutId === undefined
        ? await read('Checkout.listOpen', {})
        : await read('Checkout.get', { sessionId: checkoutId });
    if (!('answer' in found)) return toolAnswer(found);
    const [checkout] = checkoutsSchema.parse([found.answer].flat());
    if (!checkout)
      throw new NotFoundError(
        'No checkout of the person waits for its money: it is paid, or its time ran out. my_orders lists what became ' +
          'an order. For the rest, price the goods again with price_cart and prepare a new order.',
      );
    return toolAnswer({ ...found, answer: { ...checkout, whatNow: checkoutStep(checkout) } });
  }
}
