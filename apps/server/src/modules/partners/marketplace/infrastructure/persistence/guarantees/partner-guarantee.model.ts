import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { IGuaranteeTerms } from '../../../domain/guarantees/guarantee.entity.js';

/** Accepted terms. The database refuses to change or delete one. */
@Table({ schema: 'marketplace', tableName: 'partner_guarantee', underscored: true })
export class PartnerGuaranteeModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare productId: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare partnerId: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare actorUserId: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare listingVersion: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare productValueVnd: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare requiredVnd: number;
  /** Without the two amounts, which have their own columns. */
  @Column({ type: DataType.JSONB, allowNull: false }) declare terms: Omit<
    IGuaranteeTerms,
    'productValueVnd' | 'requiredVnd'
  >;
}
