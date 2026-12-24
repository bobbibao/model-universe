import { randomInt } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { IDeliveryAddress } from '@mu/domain';
import { ConflictError, InvalidRequestError } from '#common/domain/errors.js';
import { ProductsFacade } from '../../../../catalog/products/index.js';
import { mergeCartItems } from '../../domain/cart.js';
import type { ICheckoutRequest, IDeliveryPlan } from '../../domain/checkout-request.js';
import { assertMeetingPossible, type IMeetingPlace, requestedMeeting } from '../../domain/meeting.policy.js';
import { DELIVERY, type IDelivery, type IDeliveryQuote } from '../ports/delivery.interface.js';

export interface IPlannedDelivery extends IDeliveryPlan {
  readonly quote: IDeliveryQuote | null;
}

const LOWEST_CODE = 100_000;
const HIGHEST_CODE = 999_999;

@Injectable()
export class DeliveryPlanner {
  constructor(
    @Inject(DELIVERY) private readonly delivery: IDelivery,
    private readonly products: ProductsFacade,
  ) {}

  /** Asks the carrier, so call it before the transaction. */
  async plan(request: ICheckoutRequest): Promise<IPlannedDelivery> {
    const { recipientName, phone, address, ward, district, city } = request.shipping;
    const contact = { recipientName, phone };
    if (request.fulfillmentMethod === 'DIRECT_MEETING') {
      const meetingPlace = await this.meetingPlace(request);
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
    const area = await this.delivery.confirmAddress(request.deliveryAddress);
    const recipient = {
      ...contact,
      address: area.street,
      ward: area.communeName,
      district: area.districtName,
      city: area.provinceName,
    };
    return { recipient, area, meetingPlace: null, quote: await this.quote(request, area) };
  }

  /** `null` when no courier collects cash. */
  codLimitVnd({ area }: IDeliveryPlan): number | null {
    return area && this.delivery.codLimitVnd;
  }

  private async meetingPlace({ meeting }: ICheckoutRequest): Promise<IMeetingPlace> {
    const place = await this.delivery.findMeetingPlace();
    if (!place)
      throw new ConflictError('The shop has not set the address where customers collect orders yet.', {
        reason: 'SHOWROOM_MISSING',
      });
    if (!meeting) throw new InvalidRequestError('Choose a date and time.', { reason: 'MEETING_INVALID' });
    assertMeetingPossible(meeting, place, new Date());
    return place;
  }

  private async quote({ items }: ICheckoutRequest, address: IDeliveryAddress): Promise<IDeliveryQuote> {
    const wanted = mergeCartItems(items);
    const products = await this.products.findSaleItems(wanted.map(({ productId }) => productId));
    const parcel = wanted.flatMap(({ productId, quantity }) => {
      const item = products.get(productId);
      return item ? [{ item, quantity }] : [];
    });
    if (parcel.length < wanted.length)
      throw new InvalidRequestError('A product in the bag is no longer sold.', { reason: 'CART_INVALID' });
    return this.delivery.quote({ items: parcel, address });
  }
}

/** What a new order says about the visit; the customer shows the code when they collect the goods. */
export const meetingOf = ({ meeting }: ICheckoutRequest, { meetingPlace }: IDeliveryPlan, customerUserId: number) =>
  meeting && meetingPlace
    ? {
        meeting: requestedMeeting(meeting, meetingPlace, customerUserId, new Date()),
        handoverCode: String(randomInt(LOWEST_CODE, HIGHEST_CODE + 1)),
      }
    : { meeting: null, handoverCode: null };
