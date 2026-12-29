import { Column, DataType, Model, PrimaryKey, Table } from 'sequelize-typescript';

/** What the application hears, also when it asks a second time. */
export interface IOutcome {
  readonly isDone: boolean;
  readonly answer: unknown;
}

/** A change an application asked for: done at once under its key, or waiting for a confirmation. */
@Table({ schema: 'api_bridge', tableName: 'application_change', underscored: true, updatedAt: false })
export class ApplicationChangeModel extends Model {
  /** Also the code that confirms it. */
  @PrimaryKey @Column(DataType.UUID) declare id: string;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare connectionId: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare userId: number;
  /** Of a change that is done at once. */
  @Column(DataType.TEXT) declare requestKey: string | null;
  @Column({ type: DataType.TEXT, allowNull: false }) declare operation: string;
  @Column({ type: DataType.JSONB, allowNull: false }) declare input: Record<string, unknown>;
  /** Of what the person saw when they decided. */
  @Column(DataType.TEXT) declare stateDigest: string | null;
  @Column({ type: DataType.BOOLEAN, allowNull: false }) declare isCodeRequired: boolean;
  @Column(DataType.DATE) declare startedAt: Date | null;
  @Column(DataType.JSONB) declare outcome: IOutcome | null;
  @Column({ type: DataType.DATE, allowNull: false }) declare createdAt: Date;
  @Column({ type: DataType.DATE, allowNull: false }) declare expiresAt: Date;
}
