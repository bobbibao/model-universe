/** While nobody said where the goods go. */
export const placeStep = (addressCount: number): string =>
  addressCount > 0
    ? 'The fee of the delivery is missing. Ask the person which address, or whether they come to the shop.'
    : 'The fee of the delivery is missing, and the person has no address yet. Ask them for one, find its codes with ' +
      'Shipping.provinces and Shipping.communes, and keep it with Addresses.add; find_operation has all three. ' +
      'Or they add it on the site, or come to the shop.';

const AGAIN = 'If the person still wants the goods, price them again with price_cart and prepare a new order.';

/** What the person can do at each state of a checkout. */
const CHECKOUT_STEPS: Readonly<Record<string, string>> = {
  OPEN: 'The goods are kept until expiresAt. The person pays with the picture or the link; then call this again.',
  PAID: 'The money is there and the shop writes the order. Call this again in a moment.',
  COMPLETED: 'It is paid, and the order has the number orderId. follow_order shows how it goes on.',
  EXPIRED:
    'The time to pay is over and the goods are free for others again. The person must not pay the old QR code. Whoever ' +
    `paid at the last moment calls this again in a few minutes, because the order may still come. ${AGAIN}`,
  CANCELLED: `The person gave this checkout up, and nothing is to pay. ${AGAIN}`,
  FAILED:
    'The money came, but no order could be made of it any more, for example because the goods are gone. The shop gives ' +
    'the money back; the person must not pay again. They can write to the shop about it.',
};
const TOO_SMALL =
  'The person transferred less than was due, and the shop gives that back. This checkout cannot be paid any more: it ' +
  `ends at expiresAt. ${AGAIN}`;

export const checkoutStep = ({ status, underpaid }: { readonly status: string; readonly underpaid?: unknown }) =>
  status === 'OPEN' && underpaid ? TOO_SMALL : CHECKOUT_STEPS[status];

interface IOrderPayment {
  readonly paid: boolean;
  readonly onlinePayment: boolean;
}

/** The same for an order that exists already. */
export const orderPaymentStep = (orderId: number, { paid, onlinePayment }: IOrderPayment): string => {
  if (paid) return 'Nothing is to pay now. What is left, if anything, is paid when the goods come.';
  return onlinePayment
    ? 'The person pays with the picture or the link before paymentDueAt; then call this again.'
    : 'The person transfers what is missing of upfrontDueVnd to the receivingAccount and writes ' +
        `MU${orderId} with it; without an account here the shop writes to them. Somebody at the shop looks at the ` +
        'statement of the bank, so it takes a while until it counts as paid.';
};
