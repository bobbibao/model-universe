import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { IncidentDetailsDto } from '../dto/incident.dto.js';

/** Written through `IIncidentLog` only; the database refuses to change or delete a row. */
@Table({ schema: 'audit', tableName: 'incident', underscored: true, timestamps: false })
export class IncidentModel extends Model {
  @Column({ type: DataType.DATE, allowNull: false }) declare occurredAt: Date;
  @Column({ type: DataType.TEXT, allowNull: false }) declare referenceCode: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare fingerprint: string;
  @Column(DataType.TEXT) declare requestId: string | null;
  @Column({ type: DataType.JSONB, allowNull: false }) declare details: IncidentDetailsDto;
}
