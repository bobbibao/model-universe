import { Column, DataType, Model, Table } from 'sequelize-typescript';

@Table({ schema: 'inventory', tableName: 'supplier', underscored: true })
export class SupplierModel extends Model {
  @Column({ type: DataType.TEXT, allowNull: false }) declare name: string;
  @Column(DataType.TEXT) declare contactName: string | null;
  @Column(DataType.TEXT) declare contactPhone: string | null;
  @Column(DataType.TEXT) declare contactEmail: string | null;
  @Column(DataType.TEXT) declare website: string | null;
  @Column(DataType.TEXT) declare logo: string | null;
  @Column({ type: DataType.BOOLEAN, allowNull: false }) declare isActive: boolean;
}
