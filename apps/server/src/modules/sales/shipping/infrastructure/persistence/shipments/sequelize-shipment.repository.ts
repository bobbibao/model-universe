import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { literal, Op, type WhereOptions } from 'sequelize';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type {
  IRecordedShipmentEvent,
  IShipmentEvent,
  IPrintQueueFilter,
  IShipmentRepository,
  NewShipment,
  PrintState,
} from '../../../application/shipments/ports/shipment.repository.interface.js';
import { AT_SHOP, FINAL_STATUSES, GONE_STATUSES, Shipment } from '../../../domain/shipments/shipment.entity.js';
import { OrderShipmentEventModel } from './order-shipment-event.model.js';
import { OrderShipmentModel } from './order-shipment.model.js';

const inside = (transaction: ITransaction | undefined) => ({
  transaction: transaction ? toSequelizeTransaction(transaction) : null,
});

const PRINTED = {
  unprinted: { labelPrintedAt: null },
  printed: { labelPrintedAt: { [Op.ne]: null } },
  all: {},
} satisfies Record<PrintState, WhereOptions>;

const toShipment = (row: OrderShipmentModel): Shipment =>
  Shipment.restore({
    id: row.id as number,
    orderId: row.orderId,
    createdByUserId: row.createdByUserId,
    requestKey: row.requestKey,
    mode: row.mode,
    shopCode: row.shopCode ?? `MU${row.orderId}`,
    parcelIndex: row.parcelIndex,
    parcelCount: row.parcelCount,
    packagePlanId: row.packagePlanId,
    carrierId: row.carrierId,
    carrierName: row.carrierName,
    carrierCode: row.carrierCode,
    trackingNumber: row.trackingNumber,
    trackingUrl: row.trackingUrl,
    recipient: row.recipientSnapshot,
    package: row.packageSnapshot,
    shippingFeeVnd: row.shippingFeeVnd,
    codAmountVnd: row.codAmountVnd,
    status: row.status,
    carrierStatus: row.carrierStatus,
    failureReason: row.failureReason,
    lastSyncedAt: row.lastSyncedAt,
    printedAt: row.labelPrintedAt,
    printCount: row.printCount,
    createdAt: row.createdAt as Date,
  });

@Injectable()
export class SequelizeShipmentRepository implements IShipmentRepository {
  constructor(
    @InjectModel(OrderShipmentModel) private readonly shipments: typeof OrderShipmentModel,
    @InjectModel(OrderShipmentEventModel) private readonly events: typeof OrderShipmentEventModel,
  ) {}

  async add(
    { recipient, package: parcel, codAmountVnd, ...shipment }: NewShipment,
    transaction: ITransaction,
  ): Promise<number> {
    const row = await this.shipments.create(
      {
        ...shipment,
        recipientSnapshot: recipient,
        packageSnapshot: parcel,
        codAmountVnd,
        productBalanceVnd: codAmountVnd,
      },
      inside(transaction),
    );
    return row.id as number;
  }

  async find(id: number): Promise<Shipment | null> {
    const row = await this.shipments.findByPk(id);
    return row && toShipment(row);
  }

  async findByRequestKey(requestKey: string, transaction: ITransaction): Promise<Shipment | null> {
    const row = await this.shipments.findOne({ where: { requestKey }, ...inside(transaction) });
    return row && toShipment(row);
  }

  async findByTrackingNumber(trackingNumber: string): Promise<Shipment | null> {
    const row = await this.shipments.findOne({ where: { trackingNumber } });
    return row && toShipment(row);
  }

  async lock(id: number, transaction: ITransaction): Promise<Shipment | null> {
    const { LOCK } = toSequelizeTransaction(transaction);
    const row = await this.shipments.findByPk(id, { lock: LOCK.UPDATE, ...inside(transaction) });
    return row && toShipment(row);
  }

  async listOfOrder(orderId: number, transaction?: ITransaction): Promise<Shipment[]> {
    const rows = await this.shipments.findAll({ where: { orderId }, order: [['id', 'ASC']], ...inside(transaction) });
    return rows.map(toShipment);
  }

  async list(ids: readonly number[]): Promise<Shipment[]> {
    const rows = await this.shipments.findAll({ where: { id: [...ids] }, order: [['id', 'ASC']] });
    return rows.map(toShipment);
  }

  async lockAll(ids: readonly number[], transaction: ITransaction): Promise<Shipment[]> {
    const { LOCK } = toSequelizeTransaction(transaction);
    const rows = await this.shipments.findAll({
      where: { id: [...ids] },
      order: [['id', 'ASC']],
      lock: LOCK.UPDATE,
      ...inside(transaction),
    });
    return rows.map(toShipment);
  }

  async listAtShop({ state, made }: IPrintQueueFilter, limit: number): Promise<Shipment[]> {
    const rows = await this.shipments.findAll({
      where: {
        status: [...AT_SHOP],
        ...PRINTED[state],
        ...(made && { createdAt: { [Op.gte]: made.from, [Op.lt]: made.to } }),
      },
      order: [['id', 'ASC']],
      limit,
    });
    return rows.map(toShipment);
  }

  async countAtShop() {
    const count = (state: 'unprinted' | 'printed') =>
      this.shipments.count({ where: { status: [...AT_SHOP], ...PRINTED[state] } });
    const [unprinted, printed] = await Promise.all([count('unprinted'), count('printed')]);
    return { unprinted, printed };
  }

  async countParcelsWithWaybill(orderIds: readonly number[]): Promise<ReadonlyMap<number, number>> {
    const rows = await this.shipments.findAll({
      attributes: ['orderId', 'parcelIndex'],
      where: { orderId: [...orderIds], status: { [Op.notIn]: [...GONE_STATUSES] } },
      group: ['orderId', 'parcelIndex'],
    });
    const counts = new Map<number, number>();
    for (const { orderId } of rows) counts.set(orderId, (counts.get(orderId) ?? 0) + 1);
    return counts;
  }

  async countLeftBehind(orderIds: readonly number[]): Promise<ReadonlyMap<number, number>> {
    const missing = 'max(parcel_count) - count(DISTINCT parcel_index)';
    const rows = await this.shipments.findAll({
      attributes: ['orderId', [literal(missing), 'missing']],
      where: { orderId: [...orderIds], status: { [Op.ne]: 'CANCELLED' } },
      group: ['orderId'],
      having: literal(`${missing} > 0`),
    });
    return new Map(rows.map((row) => [row.orderId, Number(row.get('missing'))]));
  }

  async markPrinted(ids: readonly number[], printBatchId: number, now: Date, transaction: ITransaction): Promise<void> {
    await this.shipments.update(
      { labelPrintedAt: now, printBatchId, printCount: literal('print_count + 1') },
      { where: { id: [...ids] }, ...inside(transaction) },
    );
  }

  async listFullyBooked(orderIds: readonly number[]): Promise<ReadonlySet<number>> {
    const rows = await this.shipments.findAll({
      attributes: ['orderId'],
      where: { orderId: [...orderIds] },
      group: ['orderId'],
      having: literal('count(DISTINCT parcel_index) >= max(parcel_count)'),
    });
    return new Set(rows.map(({ orderId }) => orderId));
  }

  async listToSync(syncedBefore: Date, limit: number): Promise<Shipment[]> {
    const rows = await this.shipments.findAll({
      where: {
        mode: 'live',
        trackingNumber: { [Op.ne]: null },
        status: { [Op.notIn]: [...FINAL_STATUSES] },
        [Op.or]: [{ lastSyncedAt: null }, { lastSyncedAt: { [Op.lt]: syncedBefore } }],
      },
      order: [
        ['lastSyncedAt', 'ASC NULLS FIRST'],
        ['id', 'ASC'],
      ],
      limit,
    });
    return rows.map(toShipment);
  }

  async save({ props }: Shipment, transaction: ITransaction): Promise<void> {
    await this.shipments.update(
      {
        carrierId: props.carrierId,
        carrierName: props.carrierName,
        carrierCode: props.carrierCode,
        trackingNumber: props.trackingNumber,
        trackingUrl: props.trackingUrl,
        shippingFeeVnd: props.shippingFeeVnd,
        status: props.status,
        carrierStatus: props.carrierStatus,
        failureReason: props.failureReason,
      },
      { where: { id: props.id }, ...inside(transaction) },
    );
  }

  async claimSync(id: number, askedBefore: Date): Promise<boolean> {
    const [claimed] = await this.shipments.update(
      { lastSyncedAt: new Date() },
      { where: { id, [Op.or]: [{ lastSyncedAt: null }, { lastSyncedAt: { [Op.lt]: askedBefore } }] } },
    );
    return claimed > 0;
  }

  async remove(id: number, transaction: ITransaction): Promise<void> {
    await this.shipments.destroy({ where: { id }, ...inside(transaction) });
  }

  async addEvent(
    shipmentId: number,
    { eventId, ...event }: IShipmentEvent,
    transaction: ITransaction,
  ): Promise<boolean> {
    const where = { providerEventId: eventId };
    if (await this.events.findOne({ attributes: ['id'], where, ...inside(transaction) })) return false;
    await this.events.create({ ...event, shipmentId, providerEventId: eventId }, inside(transaction));
    return true;
  }

  async listEvents(shipmentIds: readonly number[]): Promise<IRecordedShipmentEvent[]> {
    const rows = await this.events.findAll({ where: { shipmentId: [...shipmentIds] }, order: [['id', 'ASC']] });
    return rows.map((row) => ({
      shipmentId: row.shipmentId,
      eventId: row.providerEventId,
      status: row.status,
      isApplied: row.isApplied,
      reason: row.reason,
      carrierStatus: row.carrierStatus,
      actorUserId: row.actorUserId,
      details: row.details,
      createdAt: row.createdAt as Date,
    }));
  }
}
