import { Column, DataType, Model, PrimaryKey, Table } from 'sequelize-typescript';
import type { ISettingValues, SettingKey } from '../../../domain/settings/saved-setting.js';

@Table({ schema: 'agent_gateway', tableName: 'agent_setting', underscored: true })
export class AgentSettingModel extends Model {
  @PrimaryKey @Column(DataType.TEXT) declare key: SettingKey;
  @Column({ type: DataType.JSONB, allowNull: false }) declare value: ISettingValues[SettingKey];
  /** Counts the saves; a person saves the version they saw. */
  @Column({ type: DataType.INTEGER, allowNull: false }) declare version: number;
  @Column(DataType.INTEGER) declare updatedByUserId: number | null;
}
