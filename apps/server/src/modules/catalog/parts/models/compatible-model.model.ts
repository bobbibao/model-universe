import { Column, DataType, Model, Table } from 'sequelize-typescript';

/** A model that parts fit, whether the shop sells it or not. */
@Table({ schema: 'parts', tableName: 'compatible_model', underscored: true })
export class CompatibleModelModel extends Model {
  @Column({ type: DataType.TEXT, allowNull: false }) declare code: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare name: string;
  @Column(DataType.TEXT) declare nameEn: string | null;
  @Column(DataType.TEXT) declare nameZh: string | null;
  @Column({ type: DataType.JSONB, allowNull: false }) declare aliases: string[];
  @Column({ type: DataType.TEXT, allowNull: false }) declare brandName: string;
  @Column(DataType.TEXT) declare series: string | null;
  /** Not `version`, which Sequelize keeps for its own locking. */
  @Column({ type: DataType.TEXT, field: 'version' }) declare modelVersion: string | null;
  @Column(DataType.TEXT) declare scale: string | null;
  @Column(DataType.TEXT) declare imageUrl: string | null;
  @Column(DataType.TEXT) declare note: string | null;
  @Column({ type: DataType.BOOLEAN, allowNull: false }) declare isActive: boolean;
}
