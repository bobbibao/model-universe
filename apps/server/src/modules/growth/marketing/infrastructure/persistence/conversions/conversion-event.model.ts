import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { ConversionStatus } from '../../../application/conversions/ports/conversion.repository.interface.js';
import type { AdPlatformName } from '../../../domain/shared/capability.js';

/** Counted by platform in `analytics.conversion_stats`, from which the agent knows how an ad may bid. */
@Table({ schema: 'marketing', tableName: 'conversion_event', underscored: true })
export class ConversionEventModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare orderId: number;
  @Column({ type: DataType.TEXT, allowNull: false }) declare platform: AdPlatformName;
  @Column({ type: DataType.TEXT, allowNull: false }) declare eventId: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare status: ConversionStatus;
  @Column({ type: DataType.JSONB, allowNull: false }) declare payload: object;
  @Column(DataType.TEXT) declare error: string | null;
}
