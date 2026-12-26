import { Column, DataType, Model, Table } from 'sequelize-typescript';

/** One row, once somebody changed something. */
@Table({ schema: 'mcp', tableName: 'mcp_setting', underscored: true })
export class McpSettingModel extends Model {
  @Column({ type: DataType.INTEGER, primaryKey: true }) declare id: number;
  @Column({ type: DataType.BOOLEAN, allowNull: false }) declare isOn: boolean;
  @Column({ type: DataType.JSONB, allowNull: false }) declare closedTools: string[];
  @Column({ type: DataType.INTEGER, allowNull: false }) declare messageLimit: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare version: number;
}
