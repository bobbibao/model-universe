import { Column, DataType, Model, Table } from 'sequelize-typescript';

/** Evidence that tracking follows a choice (Decree 13/2023/ND-CP): the choice and its time, never who made it. */
@Table({ schema: 'identity', tableName: 'consent_log', underscored: true, updatedAt: false })
export class ConsentModel extends Model {
  @Column({ type: DataType.BOOLEAN, allowNull: false }) declare analytics: boolean;
  @Column({ type: DataType.BOOLEAN, allowNull: false }) declare marketing: boolean;
}
