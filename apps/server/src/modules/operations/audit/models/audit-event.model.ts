import { Column, DataType, Model, Table } from 'sequelize-typescript';

export const ACTOR_TYPES = ['user', 'guest', 'agent', 'webhook', 'job'] as const;
export const OUTCOMES = ['success', 'denied', 'failure'] as const;

/** Written through `IAuditLog` only; the database refuses to change or delete a row. */
@Table({ schema: 'audit', tableName: 'audit_event', underscored: true, timestamps: false })
export class AuditEventModel extends Model {
  @Column({ type: DataType.DATE, allowNull: false }) declare occurredAt: Date;
  @Column({ type: DataType.TEXT, allowNull: false }) declare actorType: (typeof ACTOR_TYPES)[number];
  @Column(DataType.INTEGER) declare actorUserId: number | null;
  @Column({ type: DataType.TEXT, allowNull: false }) declare action: string;
  @Column(DataType.TEXT) declare entityType: string | null;
  @Column(DataType.TEXT) declare entityId: string | null;
  @Column({ type: DataType.TEXT, allowNull: false }) declare outcome: (typeof OUTCOMES)[number];
  @Column(DataType.TEXT) declare reason: string | null;
  @Column(DataType.JSONB) declare diff: Record<string, unknown> | null;
  @Column(DataType.TEXT) declare requestId: string | null;
  /** Of another company, such as Claude, when it did this in the name of the person. */
  @Column(DataType.TEXT) declare application: string | null;
}
