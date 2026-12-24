import { Column, DataType, Model, Table } from 'sequelize-typescript';

/** One approved version of a policy. The database refuses to change or delete one. */
@Table({ schema: 'policies', tableName: 'commerce_policy', underscored: true, updatedAt: false })
export class PolicyModel extends Model {
  /** One of `POLICY_NAMES`, or `staff_access:<user id>` for the scopes of an admin. */
  @Column({ type: DataType.STRING, allowNull: false }) declare name: string;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare version: number;
  @Column({ type: DataType.JSONB, allowNull: false }) declare settings: Readonly<Record<string, unknown>>;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare approvedByUserId: number;
  @Column({ type: DataType.TEXT, allowNull: false }) declare reason: string;
}
