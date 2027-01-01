import { Column, DataType, Model, Table } from 'sequelize-typescript';

/** One row, once the owner turned the endpoint on the first time. */
@Table({ schema: 'connections', tableName: 'connection_setting', underscored: true, timestamps: false })
export class ConnectionSettingModel extends Model {
  @Column({ type: DataType.INTEGER, primaryKey: true }) declare id: number;
  @Column({ type: DataType.BOOLEAN, allowNull: false }) declare isOn: boolean;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare version: number;
}
