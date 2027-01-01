import {
  COD_CANCELLATION_FEE,
  HIGHEST_BUYBACK_PERCENT,
  HOLD_DAYS,
  holdSteps,
  type IFreeShippingTier,
  MEMBER_TIERS,
  MIN_DEPOSIT_PERCENT,
  MINIMUM_HOLD_PERCENT,
  PAWN_DAILY_INTEREST_PERCENT,
  PAWN_LOAN_PERCENT,
  POINT_UNIT_VND,
  REFERRAL_ENTRY_DAYS,
  REFERRAL_POINTS,
  RETURN_WINDOW_HOURS,
  REVIEW_POINTS,
  REVIEW_WINDOW_DAYS,
  REVIEW_WITH_MEDIA_POINTS,
  SHOP_CONTACT,
} from '@mu/domain';

export interface IStoreFacts {
  readonly shopUrl: string;
  readonly paymentLinkMinutes: number;
  /** The codes everybody can use now. */
  readonly freeShipping: readonly IFreeShippingTier[];
}

const vnd = (amountVnd: number): string => `${amountVnd.toLocaleString('en-US')} VND`;

const freeShippingText = (tiers: readonly IFreeShippingTier[]): string =>
  [
    ...tiers.map(
      ({ code, minOrderVnd, maxShippingVnd }) =>
        `code ${code} pays up to ${vnd(maxShippingVnd)} of the fee from ${vnd(minOrderVnd)} of goods`,
    ),
    'members get more for points on /services/loyalty, from the lucky wheel on /uu-dai and in a sale',
  ].join('; ');

// The share of a price of 100 is the percentage itself.
const holds = holdSteps(100)
  .map(({ fromPercent, days }) => `from ${fromPercent}%: ${days} days`)
  .join('; ');

// As the shop writes them, see `apps/storefront/src/i18n/messages`.
const TIER_IN_VIETNAMESE: Readonly<Record<string, string>> = {
  ...{ BRONZE: 'Đồng', SILVER: 'Bạc', GOLD: 'Vàng' },
  ...{ PLATINUM: 'Bạch kim', EMERALD: 'Lục bảo', DIAMOND: 'Kim cương' },
};
const tiers = MEMBER_TIERS.flatMap(({ name, points, benefit }) =>
  benefit
    ? [
        `${TIER_IN_VIETNAMESE[name] ?? name} (${name} in English) from ${points} points: ${benefit.bps / 100}% more off, up to ${vnd(benefit.capVnd)}`,
      ]
    : [],
).join('; ');

/** The numbers behind the texts below, for the answers the assistant has learned (`domain/customer/slots.py`). */
const factsOf = ({ paymentLinkMinutes, freeShipping }: IStoreFacts) => ({
  address: `${SHOP_CONTACT.streetAddress}, ${SHOP_CONTACT.locality}, ${SHOP_CONTACT.region}`,
  hours: SHOP_CONTACT.hours,
  phone: SHOP_CONTACT.phoneDisplay,
  email: SHOP_CONTACT.email,
  depositPercent: MIN_DEPOSIT_PERCENT,
  cancelFeePercent: COD_CANCELLATION_FEE.percent,
  cancelFeeLeastVnd: COD_CANCELLATION_FEE.minimumVnd,
  paymentLinkMinutes,
  returnHours: RETURN_WINDOW_HOURS,
  freeShipping: freeShipping.map(({ minOrderVnd, maxShippingVnd }) => ({ minOrderVnd, maxShippingVnd })),
  holdPercent: MINIMUM_HOLD_PERCENT,
  holdSteps: holdSteps(100).map(({ fromPercent, days }) => ({ fromPercent, days })),
  holdDaysLeast: Math.min(...HOLD_DAYS),
  holdDaysMost: Math.max(...HOLD_DAYS),
  buybackPercent: HIGHEST_BUYBACK_PERCENT,
  pawnPercent: PAWN_LOAN_PERCENT,
  pawnDailyPercent: PAWN_DAILY_INTEREST_PERCENT,
  pointVnd: POINT_UNIT_VND,
  tiers: MEMBER_TIERS.flatMap(({ name, points, benefit }) =>
    benefit ? [{ name, points, percent: benefit.bps / 100 }] : [],
  ),
  reviewPoints: REVIEW_POINTS,
  reviewPhotoPoints: REVIEW_WITH_MEDIA_POINTS,
  reviewDays: REVIEW_WINDOW_DAYS,
});

/** What the pages of the shop promise its customers, as facts an assistant retells in the customer's language. */
export const storePoliciesOf = ({ shopUrl, paymentLinkMinutes, freeShipping }: IStoreFacts) => ({
  contact:
    `One showroom: ${SHOP_CONTACT.streetAddress}, ${SHOP_CONTACT.locality}, Ho Chi Minh City; open ` +
    `${SHOP_CONTACT.hours} every day. Phone and Zalo ${SHOP_CONTACT.phoneDisplay}, Facebook Messenger ` +
    `m.me/modeluniverse.vn, email ${SHOP_CONTACT.email}; also ${SHOP_CONTACT.facebook} and ${SHOP_CONTACT.tiktok}. Call or write before a visit, so the model is there to see.`,
  ordering:
    'Put the model into the bag, sign in (an account is needed; email or Google), choose the delivery and pay the ' +
    'deposit or the whole amount. Models the shop does not list can be asked for through the contact page.',
  payment:
    `Every order is paid upfront: a deposit of at least ${MIN_DEPOSIT_PERCENT}% of the merchandise, with the rest paid ` +
    'in cash to the courier on delivery, or the full amount. With online payment the customer scans a VietQR code of ' +
    `payOS that is valid for ${paymentLinkMinutes} minutes. The plan and the amount are fixed when checkout starts; to ` +
    'change them the customer cancels and checks out again. The parcel is prepared once the payment has arrived. A ' +
    'transfer that is late, wrong or without its text is matched by the staff: write to the shop with the receipt.',
  shipping:
    'Home delivery in Vietnam: checkout compares the carriers (GHN, J&T, SPX, Viettel Post, BEST, VNPost) for the exact ' +
    'address and uses the cheapest; its fee is added to the order and shown before paying. The customer gets the ' +
    'carrier and the tracking code by email and can follow the parcel on the page of the order. ' +
    `Free shipping: ${freeShippingText(freeShipping)}. Cash on delivery (COD) only after a deposit of at least ${MIN_DEPOSIT_PERCENT}% ` +
    'of the goods.',
  visit:
    `Seeing the goods first: choose the visit at checkout; a deposit of ${MIN_DEPOSIT_PERCENT}% keeps the model for the ` +
    'appointment. Who does not like it gets the whole deposit back. There is no shipping fee.',
  cancellation:
    'An order can be cancelled before it ships. Once a payment has arrived, the customer sends a request on the page of ' +
    'the order or contacts the shop, which cancels and refunds it. Fee: who cancels a COD order after the deposit ' +
    `leaves ${COD_CANCELLATION_FEE.percent}% of the deposit, at least ${vnd(COD_CANCELLATION_FEE.minimumVnd)} and ` +
    'never more than the deposit; the rest comes back. Nothing is kept of an order paid in full or of a visit to the ' +
    'shop, nor when the shop cancels or is at fault. ' +
    'Page: /order-history. A wrong address or phone number: tell the shop at once, before the parcel leaves.',
  returns:
    `A return can be requested within ${RETURN_WINDOW_HOURS} hours of delivery, on the page of the order: wrong goods, ` +
    'missing parts, a defect nobody mentioned, damage on the way, or another reason. Later than that the page takes no ' +
    'request: the customer writes to the shop or calls it, and the shop looks at the case. Film the unboxing: the whole ' +
    'parcel with its tracking code and outside before opening, then without a break or a cut until the model, its parts ' +
    'and its details were seen. Add that video and photos; keep the packaging, and do not repair, glue or build the ' +
    'model before the shop answered. The page takes no request without the video; who has none writes to the shop or calls it. The shop looks at it and agrees on the solution with the ' +
    'customer. A refund goes to the bank account of the customer after the shop has approved it.',
  hold:
    `Keeping a model: a deposit from ${MINIMUM_HOLD_PERCENT}% of the goods keeps it, longer with a larger one (${holds}); ` +
    'nobody else can buy it. The rest can be paid at any time, then it is collected or delivered. More time comes with ' +
    'a larger deposit. Who changes their mind about a hold does not lose the deposit by that: they send a request on ' +
    '/reservations, the shop looks at the case and tells them what comes back. There is no fixed fee for it, and the ' +
    'fee for a cancelled COD order does not count here. Page: /services/reserve.',
  buyback:
    'The shop buys used models, also built ones, without box, with missing or broken parts. The page /services/sell shows ' +
    `the expected price at once for models the shop knows, at most ${HIGHEST_BUYBACK_PERCENT}% of what the shop sells ` +
    'them for and less for cheap ones; staff quote the others from photos. Then the customer brings the model or sends ' +
    'it by post, not cash on delivery; the price is final once the shop has checked it and the customer agrees, and is ' +
    'paid by transfer or in cash. Whoever does not agree gets the model back.',
  trade: 'An old model can pay for part of another one: /services/trade. The difference is paid by whoever owes it.',
  pawn:
    `A loan on a model: about ${PAWN_LOAN_PERCENT}% of its selling price, after the shop has checked it. Interest ` +
    `${PAWN_DAILY_INTEREST_PERCENT}% a day, compound, never more in total than the loan; whoever comes earlier pays only ` +
    'the days that passed. The model is stored apart and is not for sale. More time: ask before the date. After the ' +
    'date it can still be redeemed; the shop contacts the customer about the next step. Page: /services/pawn.',
  selling:
    'Others can sell through the shop: apply at /services/partner with identity and bank account; the shop checks them ' +
    'and every listing. The fees are agreed with the shop.',
  points:
    `One point for each ${vnd(POINT_UNIT_VND)} paid for goods, credited once the order is delivered, paid and past the ` +
    'waiting time the shop has set. Points buy vouchers and gifts on /services/loyalty; they are not money. More points: the daily ' +
    `check-in and wheel, reviews, and bringing a friend: who signs up with the code of a member, or enters it within ` +
    `${REFERRAL_ENTRY_DAYS} days on /uu-dai, gets ${REFERRAL_POINTS.newcomer} points and the member ` +
    `${REFERRAL_POINTS.referrer}. Tiers by the points ever earned: ${tiers}. Spending points lowers no tier.`,
  vouchers:
    'Today’s codes are on /uu-dai. An order takes one discount code, the benefit of the tier on top where the bag ' +
    'allows it, and one free-shipping code. They are for goods of the shop itself, not of its partners. A code can ask ' +
    'for a minimum, a date or certain goods; the checkout says why one does not fit.',
  reviews:
    `Only buyers whose order was delivered can review a product, once per product, within ${REVIEW_WINDOW_DAYS} days: ` +
    `${REVIEW_POINTS} points, or ${REVIEW_WITH_MEDIA_POINTS} with photos or a video.`,
  goods:
    'Each page names maker, model code, scale and condition: new, used, incomplete or with a defect, and whether it is ' +
    'built. Pictures of the maker show the model, not the state of a used one; the shop sends real photos on request. ' +
    'Kits of Motor Nuclear, CangDao, Moshow and other Chinese makers are designs of their own, not copies of Gundam and not made by Bandai: never say that ' +
    'all goods are from Bandai or official Gundam goods. ' +
    'The button on a sold-out product tells the customer when it is back. Loose parts, such as weapons, hands and ' +
    'stands, are sold on /do-le, which says which models each fits.',
  account:
    'A forgotten password: the page of the sign-in sends a link that is valid for 15 minutes; look into the spam folder ' +
    'too. What the assistant remembers of a customer can be seen and deleted in the account.',
  unknown:
    'There is no confirmed information about delivery times, express delivery, opening the parcel before paying the ' +
    'courier, delivery abroad, warranty, VAT invoices, instalments, or who pays for sending a return ' +
    'back: say so and send the customer to the shop. Prices are not negotiated here.',
  contactUrl: `${shopUrl}/contact`,
  facts: factsOf({ shopUrl, paymentLinkMinutes, freeShipping }),
});
