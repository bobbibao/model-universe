import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { PostStatus } from '../../../domain/posts/marketing-post.js';

@Table({ schema: 'marketing', tableName: 'marketing_post', underscored: true })
export class MarketingPostModel extends Model {
  @Column({ type: DataType.TEXT, allowNull: false }) declare ref: string;
  @Column(DataType.TEXT) declare campaignRef: string | null;
  @Column(DataType.TEXT) declare externalId: string | null;
  @Column({ type: DataType.TEXT, allowNull: false }) declare message: string;
  @Column(DataType.TEXT) declare link: string | null;
  @Column(DataType.TEXT) declare imageUrl: string | null;
  @Column({ type: DataType.TEXT, allowNull: false }) declare status: PostStatus;
  @Column(DataType.DATE) declare scheduledAt: Date | null;
  @Column(DataType.DATE) declare publishedAt: Date | null;
  @Column(DataType.DATE) declare removedAt: Date | null;
  @Column(DataType.INTEGER) declare agentActionId: number | null;
}
