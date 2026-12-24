import { Column, DataType, Model, Table } from 'sequelize-typescript';

export const RECOMMENDATION_STRATEGIES = [
  'for_you',
  'similar',
  'related',
  'bought_together',
  'trending',
  'budget_alternative',
  'cart_addon',
] as const;
export type RecommendationStrategy = (typeof RECOMMENDATION_STRATEGIES)[number];

/** Where in the shop the recommendations stand. */
export const RECOMMENDATION_SURFACES = ['home', 'product_detail', 'cart', 'catalog', 'wishlist'] as const;
export type RecommendationSurface = (typeof RECOMMENDATION_SURFACES)[number];

/** `rec_*`: about a product the shop recommended. */
export const RECOMMENDATION_EVENTS = [
  'product_view',
  'dwell',
  'search',
  'category_view',
  'add_to_cart',
  'wishlist_add',
  'rec_impression',
  'rec_click',
  'rec_add_to_cart',
] as const;
export type RecommendationEventType = (typeof RECOMMENDATION_EVENTS)[number];

/** What somebody did in the shop. Products are listings, whatever condition was shown. */
@Table({ schema: 'engagement', tableName: 'recommendation_event', underscored: true })
export class RecommendationEventModel extends Model {
  @Column(DataType.INTEGER) declare userId: number | null;
  /** The browser, also without an account. */
  @Column({ type: DataType.STRING, allowNull: false }) declare sessionKey: string;
  @Column({ type: DataType.STRING, allowNull: false }) declare eventType: RecommendationEventType;
  @Column(DataType.INTEGER) declare productId: number | null;
  /** The product on whose page it happened. */
  @Column(DataType.INTEGER) declare sourceProductId: number | null;
  @Column(DataType.INTEGER) declare categoryId: number | null;
  @Column(DataType.STRING) declare searchQuery: string | null;
  @Column(DataType.STRING) declare strategy: RecommendationStrategy | null;
  @Column(DataType.STRING) declare surface: RecommendationSurface | null;
  @Column(DataType.INTEGER) declare dwellMs: number | null;
  @Column(DataType.INTEGER) declare priceVnd: number | null;
}
