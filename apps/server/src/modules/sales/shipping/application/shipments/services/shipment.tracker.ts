import { Inject, Injectable, Logger } from '@nestjs/common';
import { parcelHeavierEvent } from '#events/shipping.events.js';
import type { ICarrierReport, Shipment } from '../../../domain/shipments/shipment.entity.js';
import { billedWeightGram } from '../../../domain/quotes/shipping.policy.js';
import { CARRIER_GATEWAY, type ICarrierGateway, type ICarrierNotice } from '../ports/carrier-gateway.interface.js';
import {
  type IPackagePlanRepository,
  PACKAGE_PLAN_REPOSITORY,
} from '../../packing/ports/package-plan.repository.interface.js';
import { type IShipmentRepository, SHIPMENT_REPOSITORY } from '../ports/shipment.repository.interface.js';
import { ShipmentRecorder } from './shipment.recorder.js';

/** Scales differ a little; more than this costs the shop a surcharge. */
const WEIGHT_TOLERANCE = 1.1;
const ASK_AGAIN_MS = 60_000;

/** Follows what the carriers say about the parcels. */
@Injectable()
export class ShipmentTracker {
  private readonly logger = new Logger(ShipmentTracker.name);

  constructor(
    @Inject(CARRIER_GATEWAY) private readonly carriers: ICarrierGateway,
    @Inject(SHIPMENT_REPOSITORY) private readonly shipments: IShipmentRepository,
    @Inject(PACKAGE_PLAN_REPOSITORY) private readonly plans: IPackagePlanRepository,
    private readonly recorder: ShipmentRecorder,
  ) {}

  /** Asks the carrier, at most once a minute for a waybill. A carrier that does not answer is asked again later. */
  async refresh(shipment: Shipment): Promise<void> {
    const { id, trackingNumber } = shipment.props;
    if (!shipment.isLive || shipment.isFinal || trackingNumber === null) return;
    if (!(await this.shipments.claimSync(id, new Date(Date.now() - ASK_AGAIN_MS)))) return;
    try {
      await this.follow(shipment, await this.carriers.track(trackingNumber), null, null);
    } catch (error) {
      this.logger.warn('A waybill could not be followed.', { shipmentId: id }, error);
    }
  }

  /** Anybody can call the webhook who learns its address, so a real waybill is looked up at the carrier. */
  async receive({ trackingNumber, report, reason, weightGram }: ICarrierNotice): Promise<boolean> {
    const shipment = await this.shipments.findByTrackingNumber(trackingNumber);
    if (!shipment) return false;
    const current = shipment.isLive ? await this.carriers.track(trackingNumber) : report;
    if (current.status === null) return false;
    await this.follow(
      shipment,
      { ...current, reportedAt: current.reportedAt ?? report.reportedAt },
      reason,
      weightGram,
    );
    return true;
  }

  private async follow(
    shipment: Shipment,
    report: ICarrierReport,
    reason: string | null,
    weightGram: number | null,
  ): Promise<void> {
    if (report.status === null) return;
    const { id: shipmentId, orderId, trackingNumber } = shipment.props;
    const bookedWeightGram = await this.bookedWeight(shipment);
    const isHeavier = weightGram !== null && weightGram > bookedWeightGram * WEIGHT_TOLERANCE;
    const { status, carrierStatus, reportedAt } = report;
    await this.recorder.record(shipment, {
      eventId: `superai:${trackingNumber ?? ''}:${carrierStatus}:${reportedAt?.toISOString() ?? ''}`,
      status,
      reason,
      carrierStatus,
      actorUserId: null,
      details: weightGram === null ? {} : { weightGram },
      events: isHeavier
        ? [parcelHeavierEvent.of({ orderId, shipmentId, bookedWeightGram, carrierWeightGram: weightGram })]
        : [],
      apply: (locked) => {
        const hadCode = locked.props.carrierCode;
        locked.learnCarrierCode(report);
        const moved = locked.follow(report, reason);
        return moved ?? (locked.props.carrierCode === hadCode ? null : locked.props.status);
      },
    });
  }

  private async bookedWeight({ props }: Shipment): Promise<number> {
    const plans = props.packagePlanId === null ? [] : await this.plans.list(props.orderId);
    const parcel = plans
      .find(({ id }) => id === props.packagePlanId)
      ?.plan.parcels.find(({ index }) => index === props.parcelIndex);
    return parcel?.billableWeightGram ?? billedWeightGram(props.package);
  }
}
