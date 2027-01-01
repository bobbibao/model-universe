import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { addProduct } from '#test/fakes/product-rows.js';
import { insertRow } from '#test/support/insert-row.js';
import { APPROVER_ID, type GatewayTestbed, startGateway } from '../gateway-testbed.js';

const LONG_AGO = new Date('2025-01-01T00:00:00Z');

let bed: GatewayTestbed;
beforeAll(async () => {
  bed = await startGateway();
  await bed.sequelize.query(
    `INSERT INTO identity."user" (id, email, password_hash, first_name, last_name, created_at, updated_at)
     VALUES (9, '9@test.example', '-', 'Bảo', 'Lê', now(), now());
     INSERT INTO marketplace.partner_profile
       (id, user_id, request_key, request_digest, application, current_evidence_ids, created_at, updated_at)
     VALUES (7, 9, '-', '-', '{}', '[]', now(), now())`,
  );
});
afterAll(() => bed.app.close());
beforeEach(async () => {
  await bed.reset();
  for (const sku of ['A1', 'A2', 'A3']) await addProduct(bed.sequelize, { sku, created_at: LONG_AGO });
});

const discountsOf = (sku: string) =>
  bed.select<object>(
    `SELECT discount.percent, discount.revoked_at IS NOT NULL AS "isEnded" FROM pricing.product_discount discount
       JOIN products.product product ON product.id = discount.product_id
      WHERE product.sku = '${sku}' ORDER BY discount.id`,
  );
const placementOf = async (sku: string) =>
  (
    await bed.select<object>(
      `SELECT inventory_status AS status, sales_channel AS channel FROM products.product WHERE sku = '${sku}'`,
    )
  )[0];
const notices = () =>
  bed.select<object>(`SELECT severity, dedupe_key AS "dedupeKey" FROM notifications.admin_notification ORDER BY id`);
const discount = (skus: string[], percent = 10, more: object = {}) => ({ skus, percent, duration_days: 5, ...more });
const refusal = (status: number, code: string, reason?: string) => ({
  status,
  body: { code, ...(reason !== undefined && { reason }) },
});

describe('discounts of the agent', () => {
  it('are recorded with who approved them', async () => {
    const answer = await bed.approved('pricing/discounts', discount(['A1']), 'd1');
    expect(answer).toMatchObject({ status: 200, body: { detail: expect.stringMatching(/^10% off 1 SKU\(s\) from/) } });
    expect(answer.body.ref).toMatch(/^agent-action-\d+$/);
    expect(await discountsOf('A1')).toEqual([{ percent: 10, isEnded: false }]);
    expect(await bed.action('d1')).toEqual({
      status: 'applied',
      writeClass: 'shop_change',
      approvalMode: 'grant',
      threadId: 't1',
      stepNo: 2,
      approverUserId: APPROVER_ID,
      grantJti: 'grant:d1',
    });
  });

  it('never overlap; a replacement ends the whole earlier one, and its revert lets that run again', async () => {
    await bed.approved('pricing/discounts', discount(['A1', 'A2']));
    expect(await bed.approved('pricing/discounts', discount(['A1'], 12))).toMatchObject(
      refusal(409, 'overlap', 'discount_overlap'),
    );
    const replaced = await bed.approved('pricing/discounts', discount(['A1'], 12, { replace_existing: true }), 'd2');
    expect(replaced.body.detail).toMatch(/ended 2 earlier agent discount\(s\)$/);
    expect(await discountsOf('A1')).toEqual([
      { percent: 10, isEnded: true },
      { percent: 12, isEnded: false },
    ]);
    const reverted = await bed.call('actions/d2/revert', { key: 'd2:revert' });
    expect(reverted.body.detail).toBe(
      'reverted pricing/discounts: 1 discount(s) ended; 2 replaced discount(s) resumed',
    );
    expect(await discountsOf('A1')).toEqual([
      { percent: 10, isEnded: false },
      { percent: 12, isEnded: true },
    ]);
  });

  it('are held to new arrivals, one a month, the margin floor and the legal maximum, also when approved', async () => {
    await addProduct(bed.sequelize, { sku: 'NEW' });
    await addProduct(bed.sequelize, { sku: 'THIN', created_at: LONG_AGO, import_price_vnd: 600_000 });
    const receiptId = await insertRow(bed.sequelize, 'inventory.stock_import', {
      created_by_user_id: 9,
      supplier_id: await insertRow(bed.sequelize, 'inventory.supplier', {
        name: 'Agent test supplier',
        created_at: new Date(),
        updated_at: new Date(),
      }),
      created_at: new Date(),
      updated_at: new Date(),
    });
    await bed.sequelize.query(
      `INSERT INTO inventory.stock_import_item (stock_import_id, product_id, quantity, import_price_vnd, created_at, updated_at)
       SELECT ${receiptId}, id, 1, 600000, now(), now() FROM products.product WHERE sku = 'THIN'`,
    );
    const refused = async (body: object) => (await bed.approved('pricing/discounts', body)).body;
    expect(await refused(discount(['NEW']))).toMatchObject({ code: 'limit_exceeded', reason: 'new_arrival' });
    expect(await refused(discount(['THIN'], 30))).toMatchObject({ code: 'limit_exceeded', reason: 'margin_floor' });
    expect(await refused(discount(['THIN'], 51))).toMatchObject({ code: 'limit_exceeded', reason: 'legal_max' });
    expect(await refused(discount(['NOPE']))).toMatchObject({ code: 'not_found' });
    await bed.approved('pricing/discounts', discount(['A1'], 10, { campaign_ref: 'ag-abcdef12-c1' }));
    const campaign = {
      ref: 'ag-abcdef12-c1',
      name: 'C1',
      objective: 'sales',
      channels: ['promotion'],
      duration_days: 7,
    };
    await bed.approved('marketing/campaigns', campaign);
    expect((await bed.call('promotions/ag-abcdef12-c1/end')).body.detail).toBe(
      'ended 0 coupon(s) and 1 discount(s) of ag-abcdef12-c1',
    );
    expect(await refused(discount(['A1']))).toMatchObject({ code: 'limit_exceeded', reason: 'frequency' });
  });

  it('that arrive together for one product are applied one at a time: only the first goes through', async () => {
    const answers = await Promise.all(
      Array.from({ length: 15 }, () => bed.approved('pricing/discounts', discount(['A1']))),
    );
    expect(answers.filter(({ status }) => status === 200)).toHaveLength(1);
    expect(answers.filter(({ body }) => body.reason === 'discount_overlap')).toHaveLength(14);
    expect(await discountsOf('A1')).toHaveLength(1);
  });

  it('leave the goods of sellers out of a category, and are refused for one that is named', async () => {
    await addProduct(bed.sequelize, { sku: 'SELLER', created_at: LONG_AGO, partner_id: 7 });
    expect(await bed.approved('pricing/discounts', discount(['A1', 'SELLER']))).toMatchObject(
      refusal(403, 'approval_required', 'seller_workflow_required'),
    );
    const category = { category: 'uncategorized', percent: 10, duration_days: 5 };
    expect((await bed.approved('pricing/discounts', category)).body.detail).toMatch(/^10% off 3 SKU\(s\)/);
    expect(await discountsOf('SELLER')).toEqual([]);
  });
});

describe('a coupon of the agent', () => {
  const coupon = { code: 'AI-TEST01', title: 'Giảm 10%', percent: 10, duration_days: 7, campaign_ref: 'c2' };

  it('is made once, and ending it needs no approval but tells the admins', async () => {
    expect((await bed.approved('promotions/coupons', { ...coupon, usage_limit: 100 }, 'c')).status).toBe(200);
    expect(await bed.approved('promotions/coupons', coupon)).toMatchObject(refusal(409, 'overlap', 'ref_taken'));
    const ended = await bed.call('promotions/AI-TEST01/end', { body: { reason: 'ROAS' }, key: 'e' });
    expect(ended.body.detail).toBe('ended 1 coupon(s) and 0 discount(s) of AI-TEST01');
    expect(await bed.action('e')).toMatchObject({ writeClass: 'protective', approvalMode: 'protective' });
    expect(await notices()).toEqual([{ severity: 'warning', dedupeKey: 'protective:e' }]);
    expect(await bed.call('promotions/AI-NOPE99/end')).toMatchObject(refusal(404, 'not_found'));
    expect((await bed.call('actions/c/revert')).body.detail).toBe(
      'reverted promotions/coupons: coupon already disabled',
    );
  });

  it('is disabled by a revert', async () => {
    await bed.approved('promotions/coupons', coupon, 'c');
    expect((await bed.call('actions/c/revert')).body.detail).toBe('reverted promotions/coupons: coupon disabled');
    expect(await bed.select('SELECT is_active FROM loyalty.coupon')).toEqual([{ is_active: false }]);
  });
});

describe('stock, channels, tasks and checklists', () => {
  it('put goods on hold and back with a revert, but only a person releases a hold', async () => {
    const hold = { sku: 'A1', new_status: 'quarantine', reason: 'box damaged' };
    expect((await bed.approved('inventory/adjustments', hold, 'i')).body.detail).toBe(
      'A1: available -> quarantine (box damaged)',
    );
    expect(await bed.approved('inventory/adjustments', { sku: 'A1', new_status: 'restock' })).toMatchObject(
      refusal(409, 'conflict'),
    );
    expect((await bed.call('actions/i/revert')).body.detail).toBe('reverted inventory/adjustments: 1 SKU(s) restored');
    expect(await placementOf('A1')).toMatchObject({ status: 'available' });
  });

  it('a revert keeps what somebody changed since', async () => {
    await bed.approved('channels/switch', { skus: ['A1', 'A2'], to_channel: 'outlet' }, 's');
    await bed.sequelize.query(`UPDATE products.product SET sales_channel = 'web' WHERE sku = 'A2'`);
    expect((await bed.call('actions/s/revert')).body.detail).toBe(
      'reverted channels/switch: 1 SKU(s) restored; left unchanged (modified since): A2',
    );
    expect(await placementOf('A1')).toMatchObject({ channel: 'web' });
  });

  it('nothing of a switch stays when one product is unknown', async () => {
    const body = { skus: ['A1', 'NOPE'], to_channel: 'outlet' };
    expect(await bed.approved('channels/switch', body)).toMatchObject(refusal(404, 'not_found'));
    expect(await placementOf('A1')).toMatchObject({ channel: 'web' });
  });

  it('a task is cancelled only while nobody finished it', async () => {
    const task = { title: 'Kiểm kho', assignee_role: 'warehouse', due_in_days: 2 };
    await bed.approved('tasks', task, 't1');
    await bed.approved('tasks', task, 't2');
    await bed.sequelize.query(
      `UPDATE agent_gateway.agent_task SET status = 'DONE' WHERE id = (SELECT max(id) FROM agent_gateway.agent_task)`,
    );
    expect((await bed.call('actions/t1/revert')).body.detail).toMatch(/^reverted tasks: task #\d+ cancelled$/);
    expect((await bed.call('actions/t2/revert')).body.detail).toMatch(/^reverted tasks: task #\d+ left as DONE$/);
  });

  it('steps are added to the instructions and removed again', async () => {
    const added = await bed.approved('sop/checklists', { sop_id: 'packing', add_items: [' Foam ', 'Photo'] }, 'l');
    expect(added.body.detail).toBe('2 item(s) added to packing');
    const items = () =>
      bed.select<object>('SELECT text, removed_at IS NULL AS "isShown" FROM shipping.sop_checklist_item ORDER BY id');
    expect(await items()).toEqual([
      { text: 'Foam', isShown: true },
      { text: 'Photo', isShown: true },
    ]);
    expect((await bed.call('actions/l/revert')).body.detail).toBe(
      'reverted sop/checklists: 2 checklist item(s) removed',
    );
    expect(await items()).toMatchObject([{ isShown: false }, { isShown: false }]);
  });
});
