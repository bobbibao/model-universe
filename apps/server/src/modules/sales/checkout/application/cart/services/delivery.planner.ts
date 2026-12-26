import { randomInt } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { IDeliveryAddress } from '@mu/domain';
import { InvalidRequestError } from '#common/domain/errors.js';
import { type IShippingQuote, ShippingFacade } from '../../../../shipping/index.js';
import type { ICartItem } from '../../../domain/cart/cart.js';
import type { ICheckoutRequest, IDeliveryPlan } from '../../../domain/checkout/checkout-request.js';
import { CartPricer } from './cart.pricer.js';

export interface IPlannedDelivery extends IDeliveryPlan {
  readonly quote: IShippingQuote | null;
}

const LOWEST_CODE = 100_000;
const HIGHEST_CODE = 999_999;

@Injectable()
export class DeliveryPlanner {
  constructor(
    private readonly shipping: ShippingFacade,
    private readonly pricer: CartPricer,
  ) {}

  /** Asks the carrier, so call it before the transaction. */
  async plan(request: ICheckoutRequest): Promise<IPlannedDelivery> {
    const { recipientName, phone, address, ward, district, city } = request.shipping;
    const contact = { recipientName, phone };
    if (request.fulfillmentMethod === 'DIRECT_MEETING') {
      if (!request.meeting) throw new InvalidRequestError('Choose a date and time.', { reason: 'MEETING_INVALID' });
      const meetingPlace = await this.shipping.planMeeting(request.meeting);
      // The customer collects at the shop, whatever address the request names.
      const recipient = {
        ...contact,
        address: meetingPlace.address,
        ward: null,
        district: null,
        city: meetingPlace.city,
      };
      return { recipient, area: null, meetingPlace, quote: null };
    }
    if (request.fulfillmentMethod === null || !request.deliveryAddress)
      return { recipient: { ...contact, address, ward, district, city }, area: null, meetingPlace: null, quote: null };
    const area = await this.shipping.confirmAddress(request.deliveryAddress);
    const recipient = {
      ...contact,
      address: area.street,
      ward: area.communeName,
      district: area.districtName,
      city: area.provinceName,
    };
    return { recipient, area, meetingPlace: null, quote: await this.quote(request.items, area) };
  }

  /** The cheapest carrier for the bag, with the declared value of what the customer pays for the goods. */
  async quote(items: readonly ICartItem[], address: IDeliveryAddress): Promise<IShippingQuote> {
    const lines = await this.pricer.findLines(items);
    // A lack of stock does not change the parcel; the order refuses it with its own reason.
    const parcel = lines.flatMap(({ item, price, quantity }) =>
      item && price
        ? {
            productId: item.id,
            name: item.name,
            quantity,
            lineTotalVnd: price.salePriceVnd * quantity,
            packaging: item.packaging,
          }
        : [],
    );
    if (parcel.length < lines.length)
      throw new InvalidRequestError('A product in the bag is no longer sold.', { reason: 'CART_INVALID' });
    return this.shipping.quote(parcel, address);
  }

  /** `null` when no courier collects cash. */
  codLimitVnd({ area }: IDeliveryPlan): number | null {
    return area && this.shipping.codLimitVnd;
  }

  /** What a new order says about the visit; the customer shows the code when they collect the goods. */
  meetingOf({ meeting }: ICheckoutRequest, { meetingPlace }: IDeliveryPlan, customerUserId: number) {
    if (!meeting || !meetingPlace) return { meeting: null, handoverCode: null };
    return {
      meeting: { ...this.shipping.requestMeeting(meeting, meetingPlace, customerUserId) },
      handoverCode: String(randomInt(LOWEST_CODE, HIGHEST_CODE + 1)),
    };
  }
}
