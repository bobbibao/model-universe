import type { Sequelize } from 'sequelize-typescript';
import { Op } from 'sequelize';
import { seedTestDatabase, withVerifiedListPrices } from './support/testDb';
import ReviewService from '../../src/core/server/services/ReviewService';
import LoyaltyService from '../../src/core/server/services/LoyaltyService';
import OrderService from '../../src/core/server/services/OrderService';
import ConversionService from '../../src/core/server/services/marketing/ConversionService';
import ProductModel from '../../src/core/server/database/client/models/Product.Model';
import UserModel from '../../src/core/server/database/internal/models/User.Model';
import ReviewModel from '../../src/core/server/database/client/models/Review.Model';
import { REVIEW_POINTS } from '../../src/shared/review-rewards';
import { DEPOSIT } from './support/checkout';

describe('review rewards on disposable PostgreSQL', () => {
  let db: Sequelize, product: ProductModel, userId: number;
  const reviews = new ReviewService();

  beforeAll(async () => {
    jest.spyOn(ConversionService.prototype, 'recordPurchase').mockResolvedValue(undefined as never);
    db = await seedTestDatabase();
    await withVerifiedListPrices(db);
    userId = (await UserModel.findOne({ where: { role: 'USER' }, order: [['id', 'DESC']] }))!.id;
    // A model this customer has neither received nor reviewed in the seed data.
    const taken = new Set([
      ...(await reviews.pending(userId)).map((row) => row.productId),
      ...(await ReviewModel.findAll({ where: { userId } })).map((row) => row.productId),
    ]);
    product = (await ProductModel.findAll({ where: { stock: { [Op.gt]: 0 }, parentProductId: null } })).find(
      (row) => !taken.has(row.id),
    )!;
    await product.update({ stock: 10 });
  }, 600000);
  afterAll(async () => {
    jest.restoreAllMocks();
    await db?.close();
  });

  it('lists a received product for review, pays the review points once and returns the new balance', async () => {
    const baseline = (await reviews.pending(userId)).length;
    const order = await new OrderService().placeOrder(userId, {
      items: [{ productId: product.id, quantity: 1 }],
      shipping: {
        recipientName: 'Fixture Collector',
        phone: '0901234567',
        address: '12 Fixture Street',
        city: 'Fixture City',
      },
      requestKey: 'review-rewards-order',
      ...DEPOSIT,
    });
    // Not delivered yet: nothing new to review.
    expect(await reviews.pending(userId)).toHaveLength(baseline);
    await order.update({ status: 'DELIVERED', deliveredAt: new Date() });

    const pending = (await reviews.pending(userId)).find((row) => row.productId === product.id);
    expect(pending).toMatchObject({ productId: product.id, orderId: order.id });
    expect(pending!.productIds).toContain(product.id);

    const before = (await new LoyaltyService().balances(userId)).available;
    const { review, reward } = await reviews.create(userId, {
      productId: product.id,
      rating: 5,
      title: 'Sharp and well packed',
      media: [{ type: 'image', url: '/uploads/reviews/fixture.jpg' }],
    });
    expect(review.id).toBeGreaterThan(0);
    expect(reward).toEqual({ points: REVIEW_POINTS.withMedia, balance: before + REVIEW_POINTS.withMedia });
    expect((await reviews.pending(userId)).some((row) => row.productId === product.id)).toBe(false);
    // The home page's buyer voices show it with the model it is about, and never the reviewer's full name.
    const voice = (await reviews.latestPublic(20)).find((row) => row.id === review.id);
    expect(voice).toMatchObject({ rating: 5, product: { id: product.id } });
    expect(voice!.author).toMatch(/^\S+ \S\.$|^\S+$/u);

    await expect(reviews.create(userId, { productId: product.id, rating: 4, title: 'Again' })).rejects.toMatchObject({
      statusCode: 403,
    });
    expect((await new LoyaltyService().balances(userId)).available).toBe(before + REVIEW_POINTS.withMedia);
  });
});
