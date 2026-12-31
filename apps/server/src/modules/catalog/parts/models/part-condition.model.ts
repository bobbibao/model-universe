import { Column, DataType, Model, Table } from 'sequelize-typescript';

@Table({ schema: 'parts', tableName: 'part_condition', underscored: true })
export class PartConditionModel extends Model {
  @Column({ type: DataType.TEXT, allowNull: false }) declare key: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare name: string;
  @Column(DataType.TEXT) declare nameEn: string | null;
  @Column({ type: DataType.BOOLEAN, allowNull: false }) declare isNew: boolean;
  @Column({ type: DataType.BOOLEAN, allowNull: false }) declare requiresDefect: boolean;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare sortOrder: number;
  @Column({ type: DataType.BOOLEAN, allowNull: false }) declare isActive: boolean;
}
