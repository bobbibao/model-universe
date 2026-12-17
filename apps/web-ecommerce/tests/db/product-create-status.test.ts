import type { Sequelize } from 'sequelize-typescript';
import { seedTestDatabase } from './support/testDb';
import UserModel from '../../src/core/server/database/internal/models/User.Model';
import ProductService from '../../src/core/server/services/ProductService';

// Sheet "fixx web": a new product used to start as "Tạm ngưng" even when the admin wanted it on sale.
describe('the status a new product starts with', () => {
  let db: Sequelize, adminId: number;
  let serial = 0;
  const service = new ProductService();
  beforeAll(async () => {
    db = await seedTestDatabase();
    adminId = (await UserModel.findOne({ where: { role: 'ADMIN', isActive: true } }))!.id;
  }, 600000);
  afterAll(async () => {
    await db?.close();
  });
  const body = (extra: Record<string, unknown> = {}) => ({
    name: `Create status fixture ${++serial}`,
    brandName: 'Create Status Test',
    sku: `CREATE-STATUS-${serial}`,
    pricingReferenceMemberVnd: 450000,
    importPrice: 300000,
    stock: 3,
    condition: 'new',
    imageUrl: '/uploads/products/create-status.jpg',
    images: [],
    ...extra,
  });

  it('puts an admin product on sale when the form says so, with no stock until it is received', async () => {
    const product = await service.create(body({ isArchived: false }), adminId);
    expect(product).toMatchObject({ isArchived: false, listingStatus: 'published', stock: 0 });
  });

  it('keeps it hidden when the admin ticks "Tạm ngưng" or the request does not say', async () => {
    expect(await service.create(body({ isArchived: true }), adminId)).toMatchObject({ isArchived: true });
    expect(await service.create(body(), adminId)).toMatchObject({ isArchived: true });
  });

  it("holds a staff member's product for review even when the form says on sale", async () => {
    const product = await service.create(body({ isArchived: false }), adminId, { staff: true });
    expect(product).toMatchObject({ isArchived: true, listingStatus: 'review' });
  });
});
