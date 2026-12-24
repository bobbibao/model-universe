import { Column, DataType, Model, Table } from 'sequelize-typescript';

export const INCIDENT_STATUSES = ['open', 'resolved', 'ignored'] as const;
export type IncidentStatus = (typeof INCIDENT_STATUSES)[number];

/** Failures of one kind. */
@Table({ schema: 'audit', tableName: 'incident_group', underscored: true, timestamps: false })
export class IncidentGroupModel extends Model {
  @Column({ type: DataType.TEXT, allowNull: false }) declare fingerprint: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare status: IncidentStatus;
  @Column({ type: DataType.DATE, allowNull: false }) declare firstSeenAt: Date;
  @Column({ type: DataType.DATE, allowNull: false }) declare lastSeenAt: Date;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare incidentCount: number;
}
