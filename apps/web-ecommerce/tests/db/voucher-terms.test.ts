import { Op } from 'sequelize';
import type { Sequelize } from 'sequelize-typescript';
import { seedTestDatabase } from './support/testDb';
import UserModel from '../../src/core/server/database/internal/models/User.Model';
import ProductModel from '../../src/core/server/database/client/models/Product.Model';
import CouponService from '../../src/core/server/services/CouponService';
import VoucherService from '../../src/core/server/services/VoucherService';
import PromotionService from '../../src/core/server/services/PromotionService';

// Customers read every voucher's terms ("Thể lệ") and the specific reason a code does not apply to their cart.
describe('voucher terms and reasons', () => {
  let db: Sequelize, customer: UserModel, product: ProductModel, other: ProductModel;
  const start = new Date(Date.now() - 86_400_000).toISOString(),
    end = new Date(Date.now() + 30 * 86_400_000).toISOString();
  beforeAll(async () => {
    db = await seedTestDatabase();
    customer = (await UserModel.findOne({ where: { role: 'USER', isActive: true } }))!;
    const products = await ProductModel.findAll({
      where: { partnerId: null, price: { [Op.gt]: 0 }, sku: { [Op.ne]: '' } },
      order: [['id', 'ASC']],
      limit: 2,
    });
    [product, other] = products;
    await product.update({ stock: Math.max(product.stock ?? 0, 5), importPrice: Math.round(product.price * 0.5) });
    const coupons = new CouponService();
    const base = { usageLimit: null, startDate: start, expirationDate: end, isPublic: true };
    await coupons.create({
      ...base,
      code: 'TERMSMIN',
      title: 'Big basket',
      discountPercent: 5,
      minOrderVnd: product.price * 10,
      description: 'Ưu đãi cuối năm.',
    });
    await coupons.create({ ...base, code: 'TERMSTIER', title: 'Diamond only', discountPercent: 5, minTier: 'DIAMOND' });
    await coupons.create({
      ...base,
      code: 'TERMSSKU',
      title: 'One product',
      discountPercent: 5,
      eligibleSkus: [other.sku],
      usageLimit: 40,
    });
    await coupons.create({ ...base, code: 'TERMSBASKET', title: 'Basket', discountPercent: 5, cartType: 'basket' });
  }, 600000);
  afterAll(async () => {
    await db?.close();
  });

  it('explains each refusal in the customer’s words and carries the full terms', async () => {
    const { options } = await new VoucherService().evaluateCart(customer.id, [{ productId: product.id, quantity: 1 }]);
    const byCode = Object.fromEntries(options.map((option) => [option.code, option]));

    const minimum = byCode.TERMSMIN;
    expect(minimum.eligible).toBe(false);
    expect(minimum.reason).toMatch(/^Mua thêm .* sản phẩm của shop để dùng mã \(đơn tối thiểu .*\)\.$/);
    expect(minimum.terms).toMatchObject({
      description: 'Ưu đãi cuối năm.',
      minOrderVnd: product.price * 10,
      benefitType: 'discount',
      profitChecked: true,
      personal: false,
      usesLeft: null,
    });

    expect(byCode.TERMSTIER.eligible).toBe(false);
    expect(byCode.TERMSTIER.reason).toContain('Kim cương');
    expect(byCode.TERMSTIER.terms.minTier).toBe('DIAMOND');

    expect(byCode.TERMSSKU.eligible).toBe(false);
    expect(byCode.TERMSSKU.reason).toContain('phạm vi áp dụng');
    expect(byCode.TERMSSKU.terms.onlyProducts).toEqual([{ id: other.id, name: other.name }]);
    expect(byCode.TERMSSKU.terms.usesLeft).toBe(40);

    expect(byCode.TERMSBASKET.eligible).toBe(false);
    expect(byCode.TERMSBASKET.reason).toContain('từ 2 loại sản phẩm');
    expect(byCode.TERMSBASKET.terms.cartType).toBe('basket');

    // No customer-facing reason is left in English or empty.
    for (const option of options.filter((item) => !item.eligible))
      expect(option.reason).toMatch(/[ăâđêôơưàáạảãèéẹẻẽ]/i);
  });

  it('shows the same terms on the offers page', async () => {
    const hub = await new PromotionService().hub(customer.id);
    const sku = hub.standing.find((item) => item.code === 'TERMSSKU');
    expect(sku?.terms.onlyProducts).toEqual([{ id: other.id, name: other.name }]);
  });
});
