import { MIN_DEPOSIT_PERCENT, RETURN_WINDOW_DAYS } from '@mu/domain';

export interface IStoreFacts {
  readonly shopUrl: string;
  readonly paymentLinkMinutes: number;
}

/** What the shop promises its customers, as facts an assistant retells in the customer's language. */
export const storePoliciesOf = ({ shopUrl, paymentLinkMinutes }: IStoreFacts) => ({
  payment:
    `Every order is paid upfront: a deposit of at least ${MIN_DEPOSIT_PERCENT}% of the merchandise, with the rest paid ` +
    'in cash to the courier on delivery, or the full amount. With online payment the customer scans a VietQR code of ' +
    `payOS that is valid for ${paymentLinkMinutes} minutes. The plan and the amount are fixed when checkout starts; to ` +
    'change them the customer cancels and checks out again. The parcel is prepared once the payment has arrived.',
  shipping:
    'Home delivery in Vietnam: checkout compares the carriers (GHN, J&T, SPX, Viettel Post, BEST, VNPost) for the exact ' +
    'address and uses the cheapest; its fee is added to the order. The customer gets the carrier and the tracking code ' +
    'by email and can follow the parcel on the page of the order. Handing the goods over in person, at a place the shop ' +
    'confirms, is also possible.',
  cancellation:
    'An order can be cancelled before it ships. Once a payment has arrived, the shop cancels and refunds it: the ' +
    'customer contacts the shop.',
  returns: `A return can be requested within ${RETURN_WINDOW_DAYS} days of delivery.`,
  reviews: 'Only buyers whose order was delivered can review a product, once per product.',
  unknown: 'There is no confirmed information about delivery times or warranty: ask the shop.',
  contactUrl: `${shopUrl}/contact`,
});
