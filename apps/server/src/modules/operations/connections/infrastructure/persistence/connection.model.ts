import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { Audience, ConnectionScope } from '../../domain/connection-scope.js';
import type { ConnectionEnd } from '../../domain/connection.entity.js';

@Table({ schema: 'connections', tableName: 'connection', underscored: true, timestamps: false })
export class ConnectionModel extends Model {
  @Column({ type: DataType.TEXT, allowNull: false }) declare grantId: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare audience: Audience;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare userId: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare sessionVersion: number;
  @Column({ type: DataType.TEXT, allowNull: false }) declare clientId: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare returnHost: string;
  @Column({ type: DataType.ARRAY(DataType.TEXT), allowNull: false }) declare scopes: ConnectionScope[];
  @Column({ type: DataType.ARRAY(DataType.TEXT), allowNull: false, defaultValue: [] })
  declare blockedScopes: ConnectionScope[];
  @Column({ type: DataType.DATE, allowNull: false }) declare createdAt: Date;
  @Column({ type: DataType.DATE, allowNull: false }) declare expiresAt: Date;
  @Column(DataType.DATE) declare lastUsedAt: Date | null;
  @Column(DataType.DATE) declare endedAt: Date | null;
  @Column(DataType.TEXT) declare endReason: ConnectionEnd | null;
}
