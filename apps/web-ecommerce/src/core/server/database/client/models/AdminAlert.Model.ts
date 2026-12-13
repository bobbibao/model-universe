import { Column, DataType, Model, Table } from 'sequelize-typescript';

export type AdminAlertKind =
  | 'contact_received'
  | 'service_condition_proposal'
  | 'meeting_order_deposited'
  | 'cod_order_deposited'
  | 'shipment_created'
  | 'shipment_failed'
  | 'delivery_failed'
  | 'shipment_progress' // a parcel moved on (picked up, in transit, out for delivery, delivered, returned) or an in-person handover completed
  | 'pack_discrepancy' // the carrier weighed a parcel well above its package plan
  | 'meeting_change_requested'
  | 'payment_problem'
  | 'cancel_requested'
  | 'order_placed' // a customer placed an order (Telegram and the admin's live alerts)
  | 'confirmation_overdue' // an order waited too long for the shop's confirmation
  | 'refund_due'
  | 'promotion_reconciliation' // the nightly promotion reconciliation found problems
  | 'buyback_requested' // a customer asked the shop to buy or trade in an item
  | 'pawn_requested' // a customer asked for a pawn loan
  | 'partner_listing_submitted' // a partner submitted a consignment listing
  | 'return_requested' // a customer asked to return items
  | 'review_posted' // a customer reviewed a product
  | 'reservation_placed' // a customer reserved an item
  | 'catalog_issue' // a product on sale has data that will make something fail (CatalogHealthService)
  | 'system_error'; // a customer hit a technical error (shown to them only as a friendly message with a reference)

// An operational alert for the shop's staff. It is always visible in the admin; its Telegram (and email) deliveries
// are recorded per attempt in notification_delivery and can be retried.
@Table({
  tableName: 'admin_alert',
  indexes: [{ unique: true, fields: ['dedupeKey'] }, { fields: ['status', 'createdAt'] }],
})
export default class AdminAlertModel extends Model {
  @Column({ type: DataType.STRING, allowNull: false }) dedupeKey!: string;
  @Column({ type: DataType.STRING, allowNull: false }) kind!: AdminAlertKind;
  @Column(DataType.INTEGER) orderId!: number | null;
  @Column({ type: DataType.STRING, allowNull: false }) title!: string;
  @Column({ type: DataType.TEXT, allowNull: false }) content!: string;
  @Column({ type: DataType.STRING, allowNull: false, defaultValue: 'open' }) status!: 'open' | 'resolved';
  @Column(DataType.INTEGER) resolvedByUserId!: number | null;
  public static async seedData(): Promise<void> {}
}
