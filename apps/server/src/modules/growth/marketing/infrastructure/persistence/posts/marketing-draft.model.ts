import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { DraftStatus } from '../../../domain/posts/marketing-draft.js';

@Table({ schema: 'marketing', tableName: 'admin_marketing_draft', underscored: true })
export class MarketingDraftModel extends Model {
  @Column({ type: DataType.TEXT, allowNull: false }) declare ref: string;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare createdByUserId: number;
  @Column({ type: DataType.TEXT, allowNull: false }) declare status: DraftStatus;
  /** Written by the first shop too, see `draft-content.schema.ts`. */
  @Column({ type: DataType.JSONB, allowNull: false }) declare input: object;
}
