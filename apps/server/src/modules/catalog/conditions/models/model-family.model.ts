import { Column, DataType, Model, Table } from 'sequelize-typescript';

@Table({ schema: 'products', tableName: 'model_family', underscored: true })
export class ModelFamilyModel extends Model {
  /** The same seller, brand, code, name and scale make the same family. */
  @Column({ type: DataType.TEXT, allowNull: false }) declare identityKey: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare name: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare brandName: string;
  @Column(DataType.TEXT) declare modelCode: string | null;
  @Column(DataType.TEXT) declare scale: string | null;
  @Column(DataType.INTEGER) declare partnerId: number | null;
  /** What all its products have in common. */
  @Column({ type: DataType.JSONB, allowNull: false }) declare identity: object;
}
