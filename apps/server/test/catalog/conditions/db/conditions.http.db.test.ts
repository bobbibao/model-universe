import { randomUUID } from 'node:crypto';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type ITransaction, type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConditionsFacade } from '#modules/catalog/conditions/index.js';
import { addProduct } from '#test/fakes/product-rows.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { startApi } from '#test/support/test-apps.js';

const customer = signedInAs({ userId: 1, role: 'USER' });
const staff = signedInAs({ userId: 8, role: 'STAFF' });
const admin = signedInAs({ userId: 9, role: 'ADMIN' });

let app: Awaited<ReturnType<typeof startApi>>;
let sequelize: Sequelize;
let conditions: ConditionsFacade;
beforeAll(async () => {
  app = await startApi();
  sequelize = app.get(Sequelize);
  conditions = app.get(ConditionsFacade);
});
afterAll(() => app.close());

const http = () => request(app.getHttpServer());
const run = <T>(work: (transaction: ITransaction) => Promise<T>) => app.get<IUnitOfWork>(UNIT_OF_WORK).run(work);
const TYPES = '/api/v1/admin/condition-types';
const NODES = '/api/v1/admin/condition-nodes';
const send = (method: 'delete' | 'patch' | 'post', url: string, body: object = {}, person = admin) =>
  http()[method](url).set(person).set('Idempotency-Key', randomUUID()).send(body);

describe('the conditions a unit can be sold in', () => {
  interface IType {
    readonly key: string;
    readonly productCount: number;
  }
  const types = async () => (await http().get(TYPES).set(staff).expect(200)).body as IType[];
  const add = (body: object) => send('post', TYPES, { nameVi: 'Trầy xước nhẹ', nameEn: 'Light scratches', ...body });

  it('start with four whose rules never change', async () => {
    expect((await types()).map(({ key }) => key)).toEqual(['new', 'preowned', 'incomplete', 'defective']);
    for (const [key, change] of [
      ['preowned', { uniqueUnit: false }],
      ['new', { isActive: false }],
    ] as const)
      expect((await send('patch', `${TYPES}/${key}`, change)).body).toMatchObject({ reason: 'SYSTEM_CONDITION' });
    expect((await send('delete', `${TYPES}/defective`)).body).toMatchObject({ reason: 'SYSTEM_CONDITION' });

    const renamed = await send('patch', `${TYPES}/preowned`, { nameVi: 'Đã qua sử dụng', uniqueUnit: true });
    expect(renamed.body).toMatchObject({ nameVi: 'Đã qua sử dụng', nameEn: 'Pre-owned', uniqueUnit: true });
    expect(await types()).toHaveLength(4);
  });

  it('grow, are retired while products have them, and are deleted once none has', async () => {
    const added = await add({ requiresDefects: true, skuSuffix: 'tx' });
    expect(added.body).toMatchObject({
      key: 'light-scratches',
      skuSuffix: 'TX',
      isSystem: false,
      isActive: true,
      sortOrder: 50,
      requiresDefects: true,
      descriptionVi: null,
    });
    expect((await add({})).body).toMatchObject({ reason: 'CONDITION_EXISTS' });
    expect((await add({ key: 'other' })).body).toMatchObject({ skuSuffix: 'OTHE', sortOrder: 60 });

    const productId = await addProduct(sequelize, { condition: 'light-scratches' });
    expect((await send('delete', `${TYPES}/light-scratches`)).body).toMatchObject({ reason: 'CONDITION_IN_USE' });
    await send('patch', `${TYPES}/light-scratches`, { isActive: false }).expect(200);
    expect((await types()).find(({ key }) => key === 'light-scratches')).toMatchObject({ productCount: 1 });
    expect(await conditions.findUsableType('light-scratches')).toBeNull();
    expect(await conditions.findUsableType('light-scratches', { current: 'light-scratches' })).toBeTruthy();
    expect(await conditions.findUsableType('unknown', { current: 'unknown' })).toBeNull();

    await sequelize.query("UPDATE products.product SET condition = 'new' WHERE id = :productId", {
      replacements: { productId },
    });
    await send('delete', `${TYPES}/light-scratches`).expect(204);
    await send('delete', `${TYPES}/light-scratches`).expect(404);
    await send('patch', `${TYPES}/light-scratches`, {}).expect(404);
  });

  it('refuse wrong values', async () => {
    for (const wrong of [
      { key: 'Bad Key' },
      { nameVi: ' ' },
      { nameEn: '!!' },
      { skuSuffix: 'A-B' },
      { sortOrder: -1 },
    ])
      expect((await add(wrong)).status).toBe(400);
  });
});

describe('the tree of conditions', () => {
  interface INode {
    readonly id: number;
    readonly key: string;
    readonly version: number;
    readonly productCount: number;
  }
  const add = async (nameVi: string, parentId: number | null = null, body: object = {}): Promise<INode> => {
    const added = await send('post', NODES, { nameVi, parentId, selectable: true, ...body });
    expect(added.status).toBe(201);
    return added.body as INode;
  };
  const change = (id: number, body: object) => send('patch', `${NODES}/${id}`, { expectedVersion: 0, ...body });
  const remove = (id: number, expectedVersion = 0) =>
    send('delete', `${NODES}/${id}?expectedVersion=${expectedVersion}`);
  const productWith = (...nodeIds: number[]) =>
    addProduct(sequelize, { item_type_key: 'preowned', condition_node_ids: JSON.stringify(nodeIds) });

  it('counts the products below each condition, once each', async () => {
    const box = await add('Hộp', null, { selectable: false });
    const [dented, torn] = [await add('Móp', box.id), await add('Rách', box.id)];
    await productWith(dented.id, torn.id);
    await productWith(torn.id);
    const listed = (await http().get(NODES).set(staff).expect(200)).body as INode[];
    const count = ({ id }: INode) => listed.find((node) => node.id === id)?.productCount;
    expect([box, dented, torn].map(count)).toEqual([2, 1, 2]);
    expect(box).toMatchObject({ nameEn: 'Hộp', itemTypes: ['preowned'], selectionMode: 'multiple', version: 0 });
    expect(box.key).toMatch(/^custom-[0-9a-f-]{18}$/);
  });

  it('has no loop and no missing group', async () => {
    const top = await add('A');
    const below = await add('B', top.id);
    for (const parentId of [top.id, below.id, 999_999])
      expect((await change(top.id, { parentId })).body).toMatchObject({ reason: 'CONDITION_PARENT_INVALID' });
    expect((await send('post', NODES, { nameVi: 'C', parentId: 999_999 })).status).toBe(400);
  });

  it('never overwrites what somebody else just saved', async () => {
    const node = await add('Cũ', null, { key: 'old-name' });
    const answers = await Promise.all(['Một', 'Hai'].map((nameVi) => change(node.id, { nameVi })));
    expect(answers.map(({ status }) => status).toSorted((a, b) => a - b)).toEqual([200, 409]);
    expect((await remove(node.id)).body).toMatchObject({ reason: 'CONDITION_CHANGED' });
    expect((await send('post', NODES, { nameVi: 'Khác', key: 'old-name' })).body).toMatchObject({
      reason: 'CONDITION_EXISTS',
    });
    await remove(node.id, 1).expect(204);
    await remove(node.id, 1).expect(404);
    const audited = await sequelize.query(
      `SELECT action FROM audit.audit_event WHERE entity_type = 'condition_node' AND entity_id = :id ORDER BY id`,
      { replacements: { id: String(node.id) }, type: QueryTypes.SELECT },
    );
    expect(audited).toEqual(['create', 'update', 'remove'].map((action) => ({ action: `conditions.${action}` })));
  });

  it('keeps the conditions of products valid', async () => {
    const [group, other] = [await add('Khớp'), await add('Khác')];
    const loose = await add('Lỏng khớp', group.id);
    await productWith(loose.id);
    // Moving or retiring needs a confirmation, even of the group above.
    for (const body of [{ isActive: false }, { parentId: other.id }])
      expect((await change(group.id, body)).body).toMatchObject({ reason: 'CONDITION_IMPACT_CONFIRMATION' });
    // A product cannot have a group.
    for (const isConfirmed of [false, true])
      expect((await change(loose.id, { selectable: false, confirmImpact: isConfirmed })).body).toMatchObject({
        reason: 'CONDITION_IN_USE',
      });
    await change(loose.id, { isActive: false, confirmImpact: true }).expect(200);
    await expect(conditions.choose({ nodeIds: [loose.id], itemType: 'preowned' })).rejects.toMatchObject({
      code: 'invalid_request',
    });
    const kept = await conditions.choose({ nodeIds: [loose.id], itemType: 'preowned', previous: [loose.id] });
    expect(kept).toEqual({ nodeIds: [loose.id], labels: ['Khớp / Lỏng khớp'] });
  });

  it('deletes only what was never used', async () => {
    const top = await add('Phụ kiện');
    const [onProduct, offered] = [await add('Thiếu súng', top.id), await add('Thiếu đế', top.id)];
    await productWith(onProduct.id);
    for (let time = 0; time < 2; time += 1)
      await run((transaction) => conditions.remember([offered.id], { type: 'buyback', id: 5 }, transaction));
    for (const { id } of [onProduct, offered])
      expect((await remove(id)).body).toMatchObject({ reason: 'CONDITION_IN_USE' });
    expect((await remove(top.id)).body).toMatchObject({ reason: 'CONDITION_HAS_CHILDREN' });
  });
});

describe('model families', () => {
  const family = { partnerId: null, name: 'RX-93 100%', brandName: 'Bandai', modelCode: 'MG-93', scale: '1/100' };
  const familyOf = (changed: object = {}) =>
    run((transaction) => conditions.familyOf({ ...family, identity: {}, ...changed }, transaction));

  it('are one per seller and model, also when added at the same time', async () => {
    const added = await Promise.all([
      familyOf(),
      familyOf({ name: ' rx-93  100% ' }),
      familyOf({ brandName: 'BANDAI' }),
    ]);
    expect(new Set(added.map(({ id }) => id)).size).toBe(1);
    expect(await conditions.findFamily(added[0].id)).toMatchObject({ partnerId: null, modelCode: 'MG-93' });
    expect((await familyOf({ scale: '1/144' })).id).not.toBe(added[0].id);
    expect(await conditions.findFamily(999_999)).toBeNull();
  });

  it('are found by name or code, with the picture of the first product customers see', async () => {
    const { id } = await familyOf();
    await familyOf({ partnerId: 7 });
    for (const [image_url, state] of [
      ['/a.jpg', { is_archived: true }],
      ['/b.jpg', {}],
      ['/c.jpg', {}],
    ] as const)
      await addProduct(sequelize, { model_family_id: id, image_url, ...state });
    const search = async (q: string) =>
      (
        await http()
          .get(`/api/v1/model-families?q=${encodeURIComponent(q)}`)
          .expect(200)
      ).body as object[];
    expect(await search('100%')).toMatchObject([{ imageUrl: '/b.jpg' }, { scale: '1/144', imageUrl: null }]);
    expect(await search('mg-93')).toHaveLength(2);
    expect(await search('1_0')).toEqual([]);
  });
});

it('shows everybody the conditions, staff the counts, and lets only admins change them', async () => {
  for (const path of ['condition-types', 'condition-nodes', 'model-families'])
    await http().get(`/api/v1/${path}`).expect(200);
  for (const [person, status] of [
    [staff, 403],
    [customer, 403],
    [{}, 401],
  ] as const)
    for (const url of [TYPES, NODES]) {
      expect((await http().get(url).set(person)).status).toBe(person === staff ? 200 : status);
      expect((await send('post', url, {}, person)).status).toBe(status);
      expect((await send('patch', `${url}/1`, {}, person)).status).toBe(status);
      expect((await send('delete', `${url}/1`, {}, person)).status).toBe(status);
    }
});
