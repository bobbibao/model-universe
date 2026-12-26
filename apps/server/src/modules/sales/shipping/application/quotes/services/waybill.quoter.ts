import { Inject, Injectable } from '@nestjs/common';
import { isTwoLevelAddress } from '@mu/domain';
import { ConflictError, NotFoundError } from '#common/domain/errors.js';
import { OrdersFacade } from '../../../../orders/index.js';
import type { ICarrierQuote } from '../../../domain/quotes/carrier-quote.js';
import { billedWeightGram, goodsValueVnd, requireParcel } from '../../../domain/quotes/shipping.policy.js';
import type { IPackage } from '../../../domain/shipments/shipment.entity.js';
import { CARRIER_GATEWAY, type ICarrierGateway } from '../../shipments/ports/carrier-gateway.interface.js';
import { DELIVERY_SETTINGS, type IDeliverySettings } from '../../settings/ports/delivery-settings.interface.js';
import { PackagePlans } from '../../packing/services/package.plans.js';

/** What staff measured, instead of the planned carton. */
export type MeasuredPackage = Omit<IPackage, 'declaredValueVnd'>;

/** What the carriers take for one parcel of an order today. */
@Injectable()
export class WaybillQuoter {
  constructor(
    @Inject(CARRIER_GATEWAY) private readonly carriers: ICarrierGateway,
    @Inject(DELIVERY_SETTINGS) private readonly settings: IDeliverySettings,
    private readonly orders: OrdersFacade,
    private readonly plans: PackagePlans,
  ) {}

  /** The cheapest first. Never inside a transaction. */
  async quote(orderId: number, parcelIndex: number, measured: MeasuredPackage | null): Promise<ICarrierQuote[]> {
    const [order, delivery, origin] = await Promise.all([
      this.orders.find(orderId),
      this.orders.findDelivery(orderId),
      this.settings.findOrigin(),
    ]);
    if (!order || !delivery) throw new NotFoundError('The requested record was not found.');
    const parcel = requireParcel(await this.plans.peek(orderId, delivery), parcelIndex, measured !== null);
    if (!this.carriers.isEnabled) return [];
    if (!origin) throw new ConflictError('Choose the pickup warehouse first.', { reason: 'SHIPPING_ORIGIN_MISSING' });
    const isTwoLevel = isTwoLevelAddress({ communeCode: delivery.communeCode ?? '' });
    const quotes = await this.carriers.quote(
      {
        from: { provinceName: origin.provinceName, districtName: origin.districtName },
        to: {
          provinceName: delivery.city,
          districtName: (isTwoLevel ? delivery.ward : delivery.district) ?? '',
          isTwoLevel,
        },
      },
      {
        weightGram: measured ? billedWeightGram(measured) : (parcel?.billableWeightGram ?? 0),
        valueVnd: parcel?.goodsValueVnd ?? goodsValueVnd(order),
      },
    );
    return quotes
      .filter(({ feeVnd }) => feeVnd > 0)
      .toSorted((a, b) => a.feeVnd - b.feeVnd || a.carrierId - b.carrierId);
  }
}
