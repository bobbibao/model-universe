import { Column, DataType, Model, Table } from 'sequelize-typescript';

@Table({ schema: 'pricing', tableName: 'product_discount', underscored: true })
export class ProductDiscountModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare productId: number;
  @Column({ type: DataType.DOUBLE, allowNull: false }) declare percent: number;
  @Column({ type: DataType.DATE, allowNull: false }) declare startsAt: Date;
  @Column({ type: DataType.DATE, allowNull: false }) declare endsAt: Date;
  @Column(DataType.DATE) declare revokedAt: Date | null;
  @Column(DataType.TEXT) declare campaignRef: string | null;
  /** The recorded action of the agent that made it. */
  @Column(DataType.INTEGER) declare agentActionId: number | null;
}
