/** What a person can do after the shop refused something, by the reason of the refusal. The others say enough. */
const NEXT_STEPS: Readonly<Record<string, string>> = {
  CART_INVALID:
    'Some goods are gone, or fewer are left. price_cart says how many there are now; ask the person whether they want ' +
    'the order without them, and prepare it again.',
  CHECKOUT_PENDING:
    'An earlier checkout of the person still waits for its money and keeps its goods. pay_order shows it: they pay it, ' +
    'or give it up with Checkout.cancel, or it ends by itself at its expiresAt. Then prepare this order again.',
  MEETING_INVALID: 'Ask the person for another day or time, and prepare it again.',
  PAYMENT_EXPIRED:
    'The time to pay this order is over, and the shop cancels it. The person must not pay an old QR code of it. If ' +
    'they still want the goods, price them again with price_cart and prepare a new order.',
  PAYMENT_UNAVAILABLE: 'payOS does not answer now, and nothing was ordered or paid. Try again in a few minutes.',
  PRICE_CHANGED: 'Prepare it again, show the person the new numbers and ask them again.',
  QUOTE_EXPIRED: 'Prepare it again, show the person the numbers and ask them again.',
};
export const nextStepAfter = (reason: string | undefined): string | undefined => NEXT_STEPS[reason ?? ''];
