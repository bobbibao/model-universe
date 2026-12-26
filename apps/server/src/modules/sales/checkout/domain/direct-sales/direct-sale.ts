import { ConflictError } from '#common/domain/errors.js';
import type { ICartItem } from '../cart/cart.js';

interface IReceivedMoney {
  readonly method: 'CASH' | 'BANK_TRANSFER';
  /** The number of the cash receipt or of the bank transfer. */
  readonly externalReference: string;
}

/** What staff sell at the counter or for a customer on the phone. */
export interface IDirectSaleRequest {
  readonly channel: 'COUNTER' | 'ASSISTED';
  readonly fulfillment: 'HANDOVER' | 'DELIVERY';
  /** `null` for somebody without an account. */
  readonly customerUserId: number | null;
  readonly recipient: {
    readonly recipientName: string;
    readonly phone: string;
    readonly address: string;
    readonly city: string;
  };
  readonly note: string | null;
  readonly items: readonly ICartItem[];
  /** The total staff read to the customer. */
  readonly expectedTotalVnd: number;
  /** The whole price, which staff hold in their hands or saw on the bank statement; `null`: paid on delivery. */
  readonly payment: IReceivedMoney | null;
}

/** Whom and where the order names. Goods handed over at once have no address. */
export const saleRecipient = ({
  fulfillment,
  recipient,
}: Pick<IDirectSaleRequest, 'fulfillment' | 'recipient'>): IDirectSaleRequest['recipient'] => ({
  ...recipient,
  recipientName: recipient.recipientName || 'Khách lẻ',
  ...(fulfillment === 'HANDOVER' && { address: 'Nhận trực tiếp tại shop', city: '' }),
});

interface ISaleLine extends ICartItem {
  readonly salePriceVnd: number;
  /** 0 when the shop does not know it. */
  readonly unitCostVnd: number;
}

/** The price of the goods now. Throws when the shop would lose money or staff named another price. */
export const saleTotalVnd = (lines: readonly ISaleLine[], expectedTotalVnd: number): number => {
  if (lines.some(({ salePriceVnd, unitCostVnd }) => salePriceVnd < unitCostVnd))
    throw new ConflictError('A selling price is below the approved cost. Check the price of the product.', {
      reason: 'PRICE_BELOW_COST',
    });
  const totalVnd = lines.reduce((sum, { salePriceVnd, quantity }) => sum + salePriceVnd * quantity, 0);
  if (totalVnd !== expectedTotalVnd)
    throw new ConflictError('The price changed. Load the goods again and confirm the new total.', {
      reason: 'PRICE_CHANGED',
    });
  return totalVnd;
};
