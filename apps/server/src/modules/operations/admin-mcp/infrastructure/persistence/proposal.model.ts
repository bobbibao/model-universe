import { BelongsTo, Column, DataType, ForeignKey, Model, Table } from 'sequelize-typescript';
import type { ProposalState } from '../../domain/proposal.entity.js';
import { ProductChangeModel } from './product-change.model.js';

@Table({ schema: 'admin_mcp', tableName: 'proposal', underscored: true, timestamps: false })
export class ProposalModel extends Model {
  @ForeignKey(() => ProductChangeModel)
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare changeId: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare productId: number;
  @Column({ type: DataType.TEXT, allowNull: false }) declare kind: 'price' | 'stock';
  @Column({ type: DataType.JSONB, allowNull: false }) declare before: object;
  @Column({ type: DataType.JSONB, allowNull: false }) declare after: object;
  @Column({ type: DataType.TEXT, allowNull: false }) declare why: string;
  @Column(DataType.TEXT) declare stockReason: string | null;
  @Column({ type: DataType.TEXT, allowNull: false }) declare state: ProposalState;
  @Column(DataType.INTEGER) declare decidedByUserId: number | null;
  @Column(DataType.DATE) declare decidedAt: Date | null;
  @Column({ type: DataType.DATE, allowNull: false }) declare createdAt: Date;
  @BelongsTo(() => ProductChangeModel) declare origin: ProductChangeModel;
}
