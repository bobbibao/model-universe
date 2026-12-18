import type { Sequelize } from 'sequelize-typescript';
import { seedTestDatabase } from './support/testDb';
import CategoryService from '../../src/core/server/services/CategoryService';

describe('admin categories', () => {
  let db: Sequelize;
  const service = new CategoryService();
  beforeAll(async () => {
    db = await seedTestDatabase();
  }, 120000);
  afterAll(async () => {
    await db?.close();
  });

  it('uses a category name once, whatever its case, and lets a category keep its own name', async () => {
    const first = await service.create({ name: 'Duplicate Name Fixture' });
    await expect(
      service.create({ name: 'duplicate name fixture', slug: 'another-slug-fixture' }),
    ).rejects.toMatchObject({
      statusCode: 409,
    });
    await expect(service.update(first.id, { name: 'Duplicate Name Fixture', slug: first.slug })).resolves.toBeTruthy();
  });
});
