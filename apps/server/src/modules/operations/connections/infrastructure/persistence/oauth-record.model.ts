import { Column, DataType, Model, Table } from 'sequelize-typescript';

/** A code, token or request of the sign-in. Who reads this table cannot use any of them. */
@Table({ schema: 'connections', tableName: 'oauth_record', underscored: true, timestamps: false })
export class OauthRecordModel extends Model {
  @Column({ type: DataType.TEXT, primaryKey: true }) declare kind: string;
  /** SHA-256 of what the application or the browser holds. */
  @Column({ type: DataType.TEXT, primaryKey: true }) declare idHash: string;
  @Column(DataType.TEXT) declare grantId: string | null;
  @Column({ type: DataType.JSONB, allowNull: false }) declare payload: object;
  @Column(DataType.DATE) declare consumedAt: Date | null;
  @Column({ type: DataType.DATE, allowNull: false }) declare expiresAt: Date;
}
