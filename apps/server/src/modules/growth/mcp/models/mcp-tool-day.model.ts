import { Column, DataType, Model, Table } from 'sequelize-typescript';

/** What was asked of one tool on one day of the shop. */
@Table({ schema: 'mcp', tableName: 'mcp_tool_day', underscored: true, timestamps: false })
export class McpToolDayModel extends Model {
  @Column({ type: DataType.DATEONLY, primaryKey: true }) declare day: string;
  @Column({ type: DataType.TEXT, primaryKey: true }) declare tool: string;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare calls: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare errors: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare blocked: number;
}
