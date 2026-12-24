import { Column, DataType, Model, Table } from 'sequelize-typescript';

export interface IReviewMedia {
  readonly type: 'image' | 'video';
  readonly url: string;
}

/** One customer about one listing, once. */
@Table({ schema: 'engagement', tableName: 'review', underscored: true })
export class ReviewModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare userId: number;
  /** The listing, also when the customer bought another condition of the model. */
  @Column({ type: DataType.INTEGER, allowNull: false }) declare productId: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare rating: 1 | 2 | 3 | 4 | 5;
  @Column({ type: DataType.STRING, allowNull: false }) declare title: string;
  @Column(DataType.TEXT) declare content: string | null;
  /** Only in reviews from before the shop had accounts. */
  @Column(DataType.STRING) declare location: string | null;
  @Column(DataType.JSONB) declare media: IReviewMedia[] | null;
  @Column(DataType.JSONB) declare tags: string[] | null;
}
