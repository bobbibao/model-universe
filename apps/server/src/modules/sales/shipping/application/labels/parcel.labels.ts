import { Inject, Injectable } from '@nestjs/common';
import { transferMemo } from '@mu/domain';
import { OrdersFacade } from '../../../orders/index.js';
import type { IParcelLabel } from '../../domain/print-batch.js';
import type { IShipmentRecipient, Shipment } from '../../domain/shipment.entity.js';
import { type IPackagePlanRepository, PACKAGE_PLAN_REPOSITORY } from '../packing/package-plan.repository.interface.js';

/** Reads what the labels of these waybills say. */
@Injectable()
export class ParcelLabels {
  constructor(
    @Inject(PACKAGE_PLAN_REPOSITORY) private readonly plans: IPackagePlanRepository,
    private readonly orders: OrdersFacade,
  ) {}

  async of(shipments: readonly Shipment[]): Promise<IParcelLabel[]> {
    const waybills = shipments.map(({ props }) => props);
    const plans = await this.plans.findPlans(waybills.flatMap(({ packagePlanId }) => packagePlanId ?? []));
    const parcelOf = ({ packagePlanId, parcelIndex }: Shipment['props']) =>
      packagePlanId === null ? undefined : plans.get(packagePlanId)?.parcels.find(({ index }) => index === parcelIndex);
    // A planned parcel lists only what is in it; any other holds the whole order.
    const lines = await this.orders.listLines(
      waybills.filter((waybill) => !parcelOf(waybill)).map(({ orderId }) => orderId),
    );
    const gifts = await this.orders.listGifts(waybills.map(({ orderId }) => orderId));
    return waybills.map((waybill) => {
      const { orderId, recipient, package: box, carrierName, carrierCode, trackingNumber } = waybill;
      const parcel = parcelOf(waybill);
      const items =
        parcel?.items ?? (lines.get(orderId) ?? []).map(({ productName: name, quantity }) => ({ name, quantity }));
      return {
        shipmentId: waybill.id,
        orderId,
        orderCode: transferMemo(orderId),
        mode: waybill.mode,
        carrierName: carrierName ?? 'SuperAI',
        carrierCode: carrierCode ?? trackingNumber ?? '',
        trackingNumber,
        parcelIndex: waybill.parcelIndex,
        parcelCount: waybill.parcelCount,
        cartonCode: parcel?.cartonCode ?? null,
        weightGram: box.weightGram,
        recipientName: recipient.name,
        phone: recipient.phone,
        address: addressLineOf(recipient),
        codAmountVnd: waybill.codAmountVnd,
        note: recipient.note,
        items: [
          ...items.map(({ name, quantity }) => ({ name, quantity })),
          // In the first parcel, for whoever packs it.
          ...(waybill.parcelIndex === 1 ? (gifts.get(orderId) ?? []) : []).map(({ name, quantity }) => ({
            name: `Quà tặng: ${name}`,
            quantity,
          })),
        ],
        printedAt: waybill.printedAt,
        printCount: waybill.printCount,
        createdAt: waybill.createdAt,
      };
    });
  }
}

export const addressLineOf = ({
  address,
  ward,
  district,
  city,
}: Pick<IShipmentRecipient, 'address' | 'ward' | 'district' | 'city'>): string =>
  [address, ward, district, city].filter(Boolean).join(', ');
