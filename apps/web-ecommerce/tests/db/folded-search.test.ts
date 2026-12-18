import type { Sequelize } from 'sequelize-typescript';
import { seedTestDatabase } from './support/testDb';
import UserModel from '../../src/core/server/database/internal/models/User.Model';
import OrderModel from '../../src/core/server/database/client/models/Order.Model';
import UserService from '../../src/core/server/services/UserService';
import OrderService from '../../src/core/server/services/OrderService';
import DirectSaleService from '../../src/core/server/services/DirectSaleService';

// Staff type Vietnamese names as they see them, in either order, or without marks.
describe('staff search ignores Vietnamese marks and word order', () => {
  let db: Sequelize;
  beforeAll(async () => {
    db = await seedTestDatabase();
    const user = await UserModel.create({
      email: 'folded-search@test.example',
      firstName: 'Thảo Trangxq',
      lastName: 'Tăng',
      phone: '0911222333',
      passwordHash: 'not-a-real-password',
      role: 'USER',
      isActive: true,
    });
    await OrderModel.create({
      userId: user.id,
      recipientName: 'Phùng Đức Mạnhxq',
      phone: '0911222333',
      address: 'Fixture address',
      city: 'Fixture city',
      subtotal: 100000,
      total: 100000,
      status: 'PROCESSING',
      paymentStatus: 'PENDING',
      salesChannel: 'WEBSITE',
    });
  }, 600000);
  afterAll(async () => {
    await db?.close();
  });

  test('admin customer list', async () => {
    const users = new UserService();
    const count = async (q: string) => (await users.list({ q, limit: 10, offset: 0 })).count;
    for (const q of ['Tăng Thảo Trangxq', 'tang thao trangxq', 'THAO TRANGXQ', 'Thảo Trangxq Tăng', '0911 222 333'])
      expect([q, await count(q)]).toEqual([q, 1]);
    expect(await count('Trangxq Thảo')).toBe(0);
    expect(await count('%')).toBe(0);
  });

  test('direct-sale customer picker', async () => {
    const service = new DirectSaleService();
    for (const q of ['tăng thảo trangxq', 'tang thao trangxq', 'folded-search@test'])
      expect((await service.customers(q)).map((row) => row.email)).toEqual(['folded-search@test.example']);
  });

  test('admin order search by the recipient', async () => {
    const orders = new OrderService();
    const count = async (q: string) => (await orders.listAdmin({ q, limit: 10, offset: 0 })).count;
    expect(await count('phung duc manhxq')).toBe(1);
    expect(await count('Phùng Đức Mạnhxq')).toBe(1);
    expect(await count('folded-search@test')).toBe(1);
    expect(await count('%')).toBe(0);
  });
});
