import { BelongsTo, Column, DataType, ForeignKey, Model, Table } from 'sequelize-typescript';
import type { SessionAudience } from '../../../domain/sessions/session.policy.js';
import { UserModel } from '../accounts/user.model.js';

@Table({ schema: 'identity', tableName: 'session', underscored: true, updatedAt: false })
export class SessionModel extends Model {
  @Column({ type: DataType.TEXT, allowNull: false }) declare tokenHash: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare audience: SessionAudience;
  @ForeignKey(() => UserModel)
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare userId: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare sessionVersion: number;
  @Column({ type: DataType.DATE, allowNull: false }) declare expiresAt: Date;
  @Column(DataType.DATE) declare stepUpAt: Date | null;
  @BelongsTo(() => UserModel) declare user: UserModel;
}
