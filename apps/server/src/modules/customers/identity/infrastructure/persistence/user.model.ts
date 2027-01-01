import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { AccountRole, AccountScope } from '../../domain/account.entity.js';

@Table({ schema: 'identity', tableName: 'user', underscored: true })
export class UserModel extends Model {
  @Column({ type: DataType.TEXT, allowNull: false }) declare email: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare passwordHash: string;
  /** Google's id of the person, once they signed in with Google. */
  @Column(DataType.TEXT) declare googleSubject: string | null;
  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 0 }) declare sessionVersion: number;
  @Column({ type: DataType.TEXT, allowNull: false }) declare firstName: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare lastName: string;
  @Column(DataType.TEXT) declare phone: string | null;
  @Column(DataType.TEXT) declare address: string | null;
  @Column(DataType.TEXT) declare gender: 'M' | 'F' | null;
  /** `1998-05-20`. */
  @Column(DataType.DATEONLY) declare birthDate: string | null;
  /** Typed while signing up. */
  @Column(DataType.STRING(32)) declare referralCode: string | null;
  @Column(DataType.TEXT) declare avatar: string | null;
  @Column({ type: DataType.TEXT, allowNull: false, defaultValue: 'USER' }) declare role: AccountRole;
  @Column({ type: DataType.JSONB, allowNull: false, defaultValue: [] }) declare commerceScopes: AccountScope[];
  @Column({ type: DataType.BOOLEAN, allowNull: false, defaultValue: true }) declare isActive: boolean;
}
