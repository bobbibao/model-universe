import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { createToolsTestbed, LIST_PRICE_VND, type ToolsTestbed } from '../tools-testbed.js';

const PATH = '/api/v1/admin/application-proposals';

let bed: ToolsTestbed;
let productId: number;
beforeAll(async () => {
  bed = await createToolsTestbed();
});
afterAll(() => bed.app.close());
beforeEach(async () => {
  await bed.connectAgain();
  productId = await bed.addKit();
});

const why = 'Theo giá của đối thủ';
const price = (changes: object = {}) => ({
  ...{ productId, sellingPriceVnd: 1_200_000, expectedSellingPriceVnd: 1_000_000, why, ...changes },
});
const stock = (changes: object = {}) => ({
  ...{ productId, stock: 3, expectedStock: 5, reason: 'count', why: 'Đếm lại kệ', ...changes },
});
interface IProposal {
  readonly id: number;
  readonly changeId: number;
  readonly state: string;
  readonly isOutdated: boolean;
}
const list = async (query: object = { state: 'open' }) =>
  (
    await bed
      .http()
      .get(PATH)
      .query({ perPage: 100, ...query })
      .set(bed.owner)
      .expect(200)
  ).body as {
    total: number;
    items: IProposal[];
  };
const propose = async (name: 'propose_price' | 'propose_stock_change', input: object) => {
  const { structuredContent } = await bed.change(name, input);
  const { items } = await list();
  return { ...structuredContent, id: items.find(({ changeId }) => changeId === structuredContent.changeId)!.id };
};
const decide = (id: number, decision: 'approve' | 'reject', by: Record<string, string> = bed.owner) =>
  bed.http().post(`${PATH}/${id}/${decision}`).set(by).set('Idempotency-Key', randomUUID());

describe('a price', () => {
  it('changes only with the approval, to what the shop computed', async () => {
    const { id, before, after } = await propose('propose_price', price());
    expect(before).toMatchObject({ sellingPriceVnd: 1_000_000, listPriceVnd: LIST_PRICE_VND });
    expect(after.sellingPriceVnd).toBe(1_200_000);
    expect(after.listPriceVnd).toBeGreaterThan(0);
    expect(await bed.rowOf(productId)).toMatchObject({
      price_vnd: LIST_PRICE_VND,
      pricing_reference_member_vnd: 1_000_000,
    });

    await decide(id, 'approve').expect(204);
    expect(await bed.rowOf(productId)).toMatchObject({
      ...{ price_vnd: after.listPriceVnd, pricing_reference_member_vnd: 1_200_000 },
      ...{ buyback_price_vnd: after.buybackPriceVnd, target_price_approved_by_user_id: bed.ownerId },
      ...{ is_archived: false, listing_status: 'published' },
    });
    expect((await bed.auditOf(productId)).map(({ action }) => action)).toEqual([
      ...['adminMcp.propose_price', 'products.edit', 'adminMcp.approved'],
    ]);
    // Once is enough.
    expect((await decide(id, 'approve')).body).toMatchObject({ reason: 'PROPOSAL_CLOSED' });
    expect((await decide(id, 'reject')).status).toBe(409);
  });

  it('cannot be approved any more when an admin changed it since', async () => {
    const { id } = await propose('propose_price', price());
    await bed
      .http()
      .patch(`/api/v1/admin/products/${productId}`)
      .set(bed.owner)
      .send({ sellingPriceVnd: 1_100_000, expectedListPriceVnd: LIST_PRICE_VND })
      .expect(200);
    const { items } = await list();
    expect(items.find((proposal) => proposal.id === id)).toMatchObject({ isOutdated: true });
    expect((await decide(id, 'approve')).body).toMatchObject({ reason: 'PRICE_CHANGED' });
    expect((await bed.rowOf(productId)).pricing_reference_member_vnd).toBe(1_100_000);
    await decide(id, 'reject').expect(204);
  });

  it.each([
    ['the price it has', { sellingPriceVnd: 1_000_000 }, /the price already/],
    ['one on top of an old price', { expectedSellingPriceVnd: 900_000 }, /changed/],
    ['one over the limit of the shop', { sellingPriceVnd: 1_000_000_001 }, /between 1 and/],
    ['one without a reason', { why: ' ' }, /Invalid|Too small/],
  ])('is refused: %s', async (_, changes, words) => {
    const refused = await bed.change('propose_price', price(changes));
    expect(refused.isError).toBe(true);
    expect(refused.content[0]!.text).toMatch(words);
  });
});

describe('a stock correction', () => {
  it('changes only with the approval, in the ledger too', async () => {
    const { id, before, after } = await propose('propose_stock_change', stock());
    expect([before, after]).toEqual([{ stock: 5 }, { stock: 3 }]);
    expect((await bed.rowOf(productId)).stock).toBe(5);
    await decide(id, 'approve').expect(204);
    expect((await bed.rowOf(productId)).stock).toBe(3);
    const moves = await bed.readRows(
      `SELECT a.reason, a.note, a.adjusted_by_user_id AS "by", m.quantity_change AS "change"
         FROM inventory.stock_adjustment a
         JOIN inventory.stock_movement m ON m.product_id = a.product_id WHERE a.product_id = :productId`,
      { productId },
    );
    expect(moves).toEqual([{ reason: 'count', note: 'Đếm lại kệ', by: bed.ownerId, change: -2 }]);
  });

  it('cannot be approved any more after a sale', async () => {
    const { id } = await propose('propose_stock_change', stock());
    await bed.sequelize.query(`UPDATE products.product SET stock = 4 WHERE id = ${productId}`);
    expect((await decide(id, 'approve')).body).toMatchObject({ reason: 'STOCK_CHANGED' });
    expect((await bed.rowOf(productId)).stock).toBe(4);
  });
});

it('is one proposal when the same key comes several times at the same moment', async () => {
  for (const [name, input] of [
    ['propose_price', price()],
    ['propose_stock_change', stock()],
  ] as const) {
    const asked = { idempotencyKey: randomUUID(), ...input };
    const answers = await Promise.all(Array.from({ length: 4 }, () => bed.call(name, asked)));
    const ids = answers.map(({ structuredContent }) => structuredContent.changeId);
    expect(new Set(ids).size).toBe(1);
    expect(answers.filter(({ structuredContent }) => !structuredContent.isRepeated)).toHaveLength(1);
    expect((await list()).items.filter(({ changeId }) => changeId === ids[0])).toHaveLength(1);
  }
});

it('waits alone: a second one of its kind needs the first one undone', async () => {
  const { changeId } = await propose('propose_price', price());
  const second = await bed.change('propose_price', price({ sellingPriceVnd: 1_300_000 }));
  expect(second.content[0]!.text).toMatch(/Another proposal/);
  await propose('propose_stock_change', stock());
  expect((await bed.change('undo_change', { changeId })).structuredContent.after).toEqual({ state: 'undone' });
  expect((await bed.change('propose_price', price({ sellingPriceVnd: 1_300_000 }))).isError).toBeUndefined();
});

it('is decided once, by whoever comes first', async () => {
  const { id, changeId } = await propose('propose_stock_change', stock());
  const [isApproved, isUndone] = await Promise.all([
    decide(id, 'approve').then(({ status }) => status === 204),
    bed.change('undo_change', { changeId }).then(({ isError }) => !isError),
  ]);
  expect([isApproved, isUndone].filter(Boolean)).toHaveLength(1);
  expect((await bed.rowOf(productId)).stock).toBe(isApproved ? 3 : 5);
});

it('is listed for the application without the names of colleagues', async () => {
  const { changeId } = await propose('propose_price', price());
  const { structuredContent } = await bed.call('list_proposals', { state: 'open' });
  const mine = (structuredContent.proposals as { changeId: number }[]).find((one) => one.changeId === changeId);
  expect(mine).toMatchObject({ kind: 'price', why, state: 'open', isOutdated: false, application: 'Claude Code' });
  expect(JSON.stringify(structuredContent)).not.toContain('Người');
  expect(structuredContent.approvalUrl).toBe('https://shop.example/admin/ai/connections/proposals');
  expect((await list({ state: 'open', perPage: 1 })).items).toHaveLength(1);
});

it('is decided by admins only', async () => {
  const { id } = await propose('propose_price', price());
  const staff = signedInAs({ userId: await bed.addUser('STAFF'), role: 'STAFF' });
  for (const [person, status] of [
    [{}, 401],
    [staff, 403],
  ] as const) {
    expect((await bed.http().get(PATH).set(person)).status).toBe(status);
    expect((await decide(id, 'approve', person)).status).toBe(status);
    expect((await decide(id, 'reject', person)).status).toBe(status);
  }
  expect((await decide(999_999, 'approve')).status).toBe(404);
});
