import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { expect } from 'vitest';
import type { ListedPartCategoryDto } from '#modules/catalog/parts/dto/part-category.dto.js';
import type { PartConditionDto } from '#modules/catalog/parts/dto/part-condition.dto.js';
import type { PartDto } from '#modules/catalog/parts/dto/part.dto.js';
import type { PartModelDto } from '#modules/catalog/parts/dto/part-model.dto.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';

export const customer: IActor = { userId: 1, role: 'USER' };
export const stranger: IActor = { userId: 2, role: 'USER' };
export const seller: IActor = { userId: 5, role: 'STAFF' };
export const collaborator: IActor = { userId: 6, role: 'STAFF', scopes: ['collaborator'] };
export const keeper: IActor = { userId: 7, role: 'STAFF', scopes: ['warehouse'] };
export const accountant: IActor = {
  userId: 8,
  role: 'STAFF',
  scopes: ['warehouse', 'warehouse-costs', 'warehouse-counts'],
};
export const admin: IActor = { userId: 9, role: 'ADMIN' };

type Method = 'delete' | 'get' | 'post' | 'put';
interface IRefusal {
  readonly reason?: string;
  readonly code?: string;
}

/** The requests of the tests of loose parts. */
export class PartsTestbed {
  private categories: readonly ListedPartCategoryDto[] = [];
  private conditions: readonly PartConditionDto[] = [];

  constructor(private readonly app: INestApplication<App>) {}

  async prepare(): Promise<this> {
    await this.app.get(Sequelize).query(
      `INSERT INTO identity."user" (id, email, password_hash, first_name, last_name, created_at, updated_at)
       SELECT id, id || '@test.example', '-', 'Bảo', 'Lê', now(), now() FROM unnest(ARRAY[1, 2, 5, 6, 7, 8, 9]) AS id`,
    );
    this.categories = await this.send('get', 'admin/part-categories', admin);
    this.conditions = await this.send('get', 'admin/part-conditions', admin);
    return this;
  }

  request(method: Method, path: string, actor: IActor | null, body?: object, key: string = randomUUID()) {
    const sent = request(this.app.getHttpServer())[method](`/api/v1/${path}`).set('Idempotency-Key', key);
    if (actor) sent.set(signedInAs(actor));
    return body ? sent.send(body) : sent;
  }

  /** Expects what the method answers when it worked, unless the test says otherwise. */
  async send<T = IRefusal>(
    method: Method,
    path: string,
    actor: IActor | null,
    body?: object,
    status = method === 'post' ? 201 : 200,
  ): Promise<T> {
    const answer = await this.request(method, path, actor, body);
    expect(answer.status, `${method} ${path}: ${JSON.stringify(answer.body)}`).toBe(status);
    return answer.body as T;
  }

  /** By its code, such as `VK-KIEM`. */
  category(code: string): number {
    return this.categories.find((category) => category.code === code)!.id;
  }

  condition(key: string): number {
    return this.conditions.find((condition) => condition.key === key)!.id;
  }

  addModel(change: object = {}, actor = admin): Promise<PartModelDto> {
    const code = randomUUID().slice(0, 8);
    return this.send('post', 'admin/part-models', actor, {
      code,
      name: `Model ${code}`,
      brandName: 'Bandai',
      ...change,
    });
  }

  /** On sale for 150,000 VND, with 5 units that cost 60,000 VND each, unless a test says otherwise. */
  sheet(change: object = {}) {
    return {
      name: 'Kiếm Destiny Gundam',
      status: 'selling',
      categoryId: this.category('VK-KIEM'),
      conditionId: this.condition('new_from_kit'),
      source: 'whole_kit',
      imageUrl: '/uploads/sword.webp',
      listPriceVnd: 150_000,
      stock: { quantity: 5, unitCostVnd: 60_000 },
      ...change,
    };
  }

  add(change: object = {}, actor = admin): Promise<PartDto> {
    return this.send('post', 'admin/parts', actor, this.sheet(change));
  }

  get(id: number, actor = admin): Promise<PartDto> {
    return this.send('get', `admin/parts/${id}`, actor);
  }

  /** What the form of the admin site sends back, with this change. */
  async edit<T = PartDto>(id: number, change: object, actor = admin, status = 200): Promise<T> {
    const part = await this.get(id);
    const { name, categoryId, extraCategoryIds, compatibilityNote, conditionId, defect, source, sourceNote } = part;
    const { warehouseLocation, dimensions, joint, packaging, description, imageUrl, images, listPriceVnd, sale } = part;
    const body = {
      ...{ version: part.version, sku: part.sku, status: part.status },
      ...{ name, categoryId, extraCategoryIds, compatibilityNote, conditionId, defect, source, sourceNote },
      ...{ warehouseLocation, dimensions, joint, packaging, description, imageUrl, images, listPriceVnd, sale },
      compatibility: part.compatibility.map((fit) => ({ modelId: fit.modelId, status: fit.status, note: fit.note })),
      ...change,
    };
    return this.send('put', `admin/parts/${id}`, actor, body, status);
  }
}
