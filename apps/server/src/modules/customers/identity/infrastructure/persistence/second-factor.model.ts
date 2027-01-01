import { Column, DataType, Model, Table } from 'sequelize-typescript';

@Table({ schema: 'identity', tableName: 'second_factor', underscored: true })
export class SecondFactorModel extends Model {
  @Column({ type: DataType.INTEGER, primaryKey: true }) declare userId: number;
  /** Encrypted, like the pending one. */
  @Column(DataType.TEXT) declare secret: string | null;
  @Column(DataType.TEXT) declare pendingSecret: string | null;
  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 0 }) declare lastTimeStep: number;
  @Column({ type: DataType.JSONB, allowNull: false, defaultValue: [] }) declare recoveryCodeHashes: string[];
}
