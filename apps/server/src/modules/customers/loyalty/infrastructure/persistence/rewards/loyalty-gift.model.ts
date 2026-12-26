import { Column, DataType, Model, Table } from 'sequelize-typescript';

@Table({ schema: 'loyalty', tableName: 'loyalty_gift', underscored: true })
export class LoyaltyGiftModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare productId: number;
  @Column({ type: DataType.STRING, allowNull: false }) declare titleEn: string;
  @Column({ type: DataType.STRING, allowNull: false }) declare titleVi: string;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare pointsCost: number;
  @Column({ type: DataType.BOOLEAN, allowNull: false, defaultValue: true }) declare isActive: boolean;
  @Column(DataType.INTEGER) declare createdByUserId: number | null;
  @Column(DataType.INTEGER) declare policyVersion: number | null;
}
