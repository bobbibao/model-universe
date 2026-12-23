import { Column, DataType, Model, Table } from 'sequelize-typescript';

@Table({ schema: 'loyalty', tableName: 'voucher_claim', underscored: true, updatedAt: false })
export class VoucherClaimModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare couponId: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare userId: number;
}
