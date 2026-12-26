import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { INewListingReview } from '../../../domain/units/listing-qc.js';

/** Reviews of units before they go on sale. The table lies beside the products, but only trade-in uses it. */
@Table({ schema: 'products', tableName: 'listing_qc_review', underscored: true })
export class ListingReviewModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare buybackRequestId: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare productId: number;
  @Column({ type: DataType.JSONB, allowNull: false }) declare checks: INewListingReview['checks'];
  @Column({ type: DataType.TEXT, allowNull: false }) declare result: INewListingReview['result'];
  @Column({ type: DataType.TEXT, allowNull: false }) declare notes: string;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare reviewerUserId: number;
  @Column({ type: DataType.DATE, allowNull: false }) declare reviewedAt: Date;
  @Column({ type: DataType.TEXT, allowNull: false }) declare listingDigest: string;
  @Column(DataType.DATE) declare invalidatedAt: Date | null;
  @Column(DataType.TEXT) declare invalidatedReason: string | null;
}
