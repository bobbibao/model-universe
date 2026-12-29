import { randomBytes, randomUUID } from 'node:crypto';
import { generate, generateSecret } from 'otplib';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { SecretCipher } from '#modules/customers/identity/infrastructure/crypto/secret.cipher.js';
import { ApplicationChangesService } from '#modules/operations/api-bridge/index.js';
import { CONNECTION_SCOPES } from '#modules/operations/connections/index.js';
import { insertRow } from '#test/support/insert-row.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { createToolsTestbed, type ToolsTestbed } from '../tools-testbed.js';

const CHANGES = '/api/v1/admin/connections/changes';
const EVERYTHING = [...CONNECTION_SCOPES];
const PICTURE = 'https://pictures.example/a.png';
// The smallest PNG there is.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

interface IAnswer {
  readonly isError: boolean;
  readonly text: string;
  readonly body: Readonly<Record<string, unknown>> & { readonly changeId: string; readonly answer: never };
}

let bed: ToolsTestbed;
let token: string;
let secret: string;
let sequence = 0;

const call = async (name: string, input: object, by = token): Promise<IAnswer> => {
  const { isError = false, content } = await bed.call(name, input, by);
  const { text } = content[0]!;
  return { isError, text, body: (text.startsWith('{') ? JSON.parse(text) : {}) as IAnswer['body'] };
};
const prepare = (operation: string, input: object, by = token) => call('prepare_change', { operation, input }, by);
const confirm = (changeId: string, by = token) => call('confirm_change', { changeId }, by);
const addCategory = () => {
  const name = `Danh mục ${sequence++}`;
  const now = { created_at: new Date(), updated_at: new Date() };
  return insertRow(bed.sequelize, 'categories.category', { name, slug: randomUUID(), ...now });
};
const nameOf = async (categoryId: number) => {
  const [row] = await bed.readRows<{ name: string }>('SELECT name FROM categories.category WHERE id = :categoryId', {
    categoryId,
  });
  return row!.name;
};
const auditOf = (action: string) =>
  bed.readRows<Record<string, unknown>>(
    'SELECT * FROM audit.audit_event WHERE action = :action ORDER BY id DESC LIMIT 1',
    { action },
  );
/** The limit is for a connection, and some tests need many calls. */
const connect = async (scopes: string[] = EVERYTHING, actor = bed.owner) =>
  (await bed.connect({ scopes, actor })).access_token;
/** The app's code now, forgetting that an earlier test used it. */
const freshCode = async () => {
  await bed.sequelize.query('UPDATE identity.second_factor SET last_time_step = 0');
  return generate({ secret });
};

beforeAll(async () => {
  vi.stubEnv('SECOND_FACTOR_KEY', randomBytes(32).toString('base64'));
  bed = await createToolsTestbed();
  secret = generateSecret();
  const { ownerId, sequelize, app } = bed;
  await sequelize.query(
    `INSERT INTO identity.second_factor (user_id, secret, created_at, updated_at) VALUES (:ownerId, :sealed, now(), now())`,
    {
      replacements: {
        ownerId,
        sealed: app.get(SecretCipher, { strict: false }).encrypt(secret, `second-factor:${ownerId}`),
      },
    },
  );
  token = await connect();
});
afterAll(async () => {
  await bed.app.close();
  vi.unstubAllEnvs();
});

describe('change_shop', () => {
  const supplier = () => ({ name: `Nhà cung cấp ${sequence++}` });

  it('does everyday work at once, and only once for a key', async () => {
    const asked = { operation: 'Supplier.create', input: supplier(), idempotencyKey: randomUUID() };
    const { body, isError } = await call('change_shop', asked);
    expect(isError).toBe(false);
    expect(body.answer).toMatchObject(asked.input);
    expect((await call('change_shop', asked)).body.answer).toEqual(body.answer);
    const rows = await bed.readRows('SELECT 1 FROM inventory.supplier WHERE name = :name', asked.input);
    expect(rows).toHaveLength(1);

    const other = await call('change_shop', { ...asked, input: supplier() });
    expect(other).toMatchObject({ isError: true });
    expect(other.text).toContain('used for something else');
  });

  it('keeps nothing of what the shop refused, so the key can come again', async () => {
    const asked = { operation: 'Supplier.create', idempotencyKey: randomUUID() };
    const refused = await call('change_shop', { ...asked, input: { name: '' } });
    expect(refused).toMatchObject({ isError: true, body: { code: 'invalid_request' } });
    expect(await call('change_shop', { ...asked, input: supplier() })).toMatchObject({ isError: false });
  });

  it('sends what needs a confirmation to the other tools', async () => {
    const asked = { operation: 'Supplier.remove', input: { supplierId: 1 }, idempotencyKey: randomUUID() };
    expect((await call('change_shop', asked)).text).toContain('Use prepare_change');
    expect((await prepare('Supplier.create', supplier())).text).toContain('Use change_shop');
    expect((await prepare('AdminOrder.list', {})).text).toContain('Use read_shop');
    expect((await prepare('AdminScope.assign', { userId: 1 })).text).toContain('There is no operation');
    expect((await prepare('AdminConnection.withdraw', { connectionId: 1 })).text).toContain('There is no operation');
  });

  it('takes pictures as links', async () => {
    bed.web.pictures.set(PICTURE, PNG);
    const upload = (links: string[]) =>
      call('change_shop', { operation: 'AdminProduct.uploadPictures', input: { links }, idempotencyKey: randomUUID() });
    const { text, isError } = await upload([PICTURE]);
    expect(text).toMatch(/\.webp|https?:/);
    expect(isError).toBe(false);
    expect((await upload(['https://pictures.example/none.png'])).text).toContain('could not be read');
    expect((await upload(['http://pictures.example/a.png'])).text).toContain('https addresses');
  });
});

it('keeps a photo for the papers of the shop', async () => {
  bed.web.pictures.set(PICTURE, PNG);
  const asked = { link: PICTURE, purpose: 'refund_transfer', idempotencyKey: randomUUID() };
  const { body, isError } = await call('keep_photo', asked);
  expect(isError).toBe(false);
  expect((await call('keep_photo', asked)).body).toEqual(body);
  const [file] = await bed.readRows('SELECT * FROM media.media_object WHERE id = :fileId', { fileId: body.fileId });
  expect(file).toMatchObject({ purpose: 'refund_transfer', uploaded_by_user_id: bed.ownerId });
  const reader = await connect(['orders:read']);
  expect((await call('keep_photo', { ...asked, idempotencyKey: randomUUID() }, reader)).text).toContain(
    'may only read',
  );
});

describe('prepare_change and confirm_change', () => {
  it('says what will happen, changes nothing, and does it once after the yes', async () => {
    const categoryId = await addCategory();
    const before = await nameOf(categoryId);
    const { body, isError } = await prepare('AdminCategories.update', { categoryId, name: 'Tên mới' });
    expect(isError).toBe(false);
    expect(body).toMatchObject({
      sentence: 'Đổi tên danh mục, khách thấy ngay',
      asked: expect.arrayContaining([{ label: 'Tên', value: 'Tên mới' }]) as unknown,
      now: expect.arrayContaining([{ label: 'Tên', value: before }]) as unknown,
    });
    expect(await nameOf(categoryId)).toBe(before);

    const done = await confirm(body.changeId);
    expect(done).toMatchObject({ isError: false, body: { answer: { id: categoryId, name: 'Tên mới' } } });
    expect(await nameOf(categoryId)).toBe('Tên mới');
    // Asked again it answers the same, and a later change by somebody else stays.
    await bed.sequelize.query('UPDATE categories.category SET name = :name WHERE id = :categoryId', {
      replacements: { name: 'Của người khác', categoryId },
    });
    expect((await confirm(body.changeId)).body.answer).toEqual(done.body.answer);
    expect(await nameOf(categoryId)).toBe('Của người khác');
  });

  it('does one of two confirmations at the same moment', async () => {
    const productId = await bed.addKit({ stock: 5 });
    const { body } = await prepare('Stock.adjust', {
      ...{ correction: { mode: 'add', value: 1 }, reason: 'found' },
      items: [{ productId, expectedStock: 5 }],
    });
    await Promise.all([confirm(body.changeId), confirm(body.changeId)]);
    expect(await bed.rowOf(productId)).toMatchObject({ stock: 6 });
  });

  it('does nothing when something changed since', async () => {
    const productId = await bed.addKit({ stock: 5 });
    const { body } = await prepare('Stock.adjust', {
      ...{ correction: { mode: 'set', value: 9 }, reason: 'count' },
      items: [{ productId, expectedStock: 5 }],
    });
    expect(body.now).toContainEqual({ label: 'Tồn kho', value: '5' });
    await bed.sequelize.query('UPDATE products.product SET stock = 4 WHERE id = :productId', {
      replacements: { productId },
    });
    expect((await confirm(body.changeId)).text).toContain('Something changed since');
    expect(await bed.rowOf(productId)).toMatchObject({ stock: 4 });
    expect((await confirm(body.changeId)).text).toContain('This confirmation is over');
  });

  it('takes a code only from the connection it was for, and only for ten minutes', async () => {
    const categoryId = await addCategory();
    const { body } = await prepare('AdminCategories.remove', { categoryId });
    const other = await connect();
    expect((await confirm(body.changeId, other)).text).toContain('This confirmation is over');
    await bed.sequelize.query('UPDATE api_bridge.application_change SET expires_at = now() WHERE id = :id', {
      replacements: { id: body.changeId },
    });
    expect((await confirm(body.changeId)).text).toContain('This confirmation is over');
    expect(await nameOf(categoryId)).toBeTruthy();
    await bed.app.get(ApplicationChangesService, { strict: false }).removeEnded();
    const left = await bed.readRows('SELECT 1 FROM api_bridge.application_change WHERE id = :id', {
      id: body.changeId,
    });
    expect(left).toEqual([]);
  });

  it('checks the input before it asks anybody', async () => {
    const wrong = await prepare('AdminCategories.update', { categoryId: 1, name: 5 });
    expect(wrong).toMatchObject({ isError: true });
    expect(wrong.text).toContain('does not take that. name:');
    expect((await prepare('AdminCategories.update', { categoryId: 1, title: 'x' })).text).toContain(
      'does not know title',
    );
  });

  it('needs the right to change an area, and shows nothing the connection may not see', async () => {
    const reader = await connect(['products:read', 'orders:read']);
    const refused = await prepare('AdminCategories.remove', { categoryId: await addCategory() }, reader);
    expect(refused.text).toContain('it lacks products:write');
    const asked = { operation: 'Supplier.create', input: { name: 'Không được' }, idempotencyKey: randomUUID() };
    expect((await call('change_shop', asked, reader)).text).toContain('it lacks products:write');

    const customerId = await bed.addUser();
    const withoutPersonal = await connect(['shop:read', 'shop:write']);
    const { body, text } = await prepare(
      'AdminAccount.changeStatus',
      { userId: customerId, isActive: false },
      withoutPersonal,
    );
    expect(body.changeId).toBeDefined();
    expect(text).toContain('[ẩn]');
    expect(text).not.toContain('@example.com');
  });

  it('names the application in the audit log, for the module and for the owner', async () => {
    const { body } = await prepare('AdminCategories.remove', { categoryId: await addCategory() });
    await confirm(body.changeId);
    const [line] = await auditOf('adminMcp.run');
    expect(line).toMatchObject({
      ...{ actor_user_id: bed.ownerId, application: 'Claude Code', entity_id: 'AdminCategories.remove' },
      diff: { changeId: body.changeId, what: 'Xóa danh mục', hasCode: false },
    });
    const productId = await bed.addKit({});
    await confirm((await prepare('AdminProduct.archive', { productId })).body.changeId);
    const [archived] = await auditOf('products.archive');
    expect(archived).toMatchObject({ application: 'Claude Code', connection_id: line!.connection_id });

    const { body: log } = await bed
      .http()
      .get('/api/v1/admin/audit/events')
      .query({ action: 'adminMcp.', isByApplication: 'true' })
      .set(bed.owner)
      .expect(200);
    expect(log).toMatchObject({
      items: expect.arrayContaining([expect.objectContaining({ application: 'Claude Code' })]) as unknown,
    });
    const { body: check } = await bed.http().get('/api/v1/admin/audit/check').set(bed.owner).expect(200);
    expect(check).toMatchObject({ events: null });
  });
});

describe('a change with a code', () => {
  let version = 0;
  const goal = (percent: number) => ({
    change: {
      key: 'growth.goal',
      value: { revenue_target_vnd: 'auto', margin_floor_pct: percent, max_spend_ratio_pct: 10 },
    },
    expectedVersion: version,
  });
  const prepareGoal = async (percent: number, by = token) => {
    const { body, isError, text } = await prepare('AdminAgentSettings.change', goal(percent), by);
    if (isError) throw new Error(text);
    return body.changeId;
  };
  const savedPercent = async () => {
    const [row] = await bed.readRows<{ percent: number; version: number }>(
      `SELECT (value->>'margin_floor_pct')::int AS percent, version FROM agent_gateway.agent_setting WHERE key = 'growth.goal'`,
    );
    version = row?.version ?? 0;
    return row?.percent;
  };
  const page = (changeId: string, actor = bed.owner) => bed.http().get(`${CHANGES}/${changeId}`).set(actor);
  const approve = (changeId: string, code: string, actor = bed.owner) =>
    bed.http().post(`${CHANGES}/${changeId}/approve`).set(actor).send({ code });

  it('waits for the page of the shop, which does it with the code of the app', async () => {
    token = await connect();
    const changeId = await prepareGoal(21);
    const waiting = await confirm(changeId);
    expect(waiting.body).toMatchObject({
      isDone: false,
      link: `https://shop.example/admin/ai/connections/confirm/${changeId}`,
    });
    expect(await savedPercent()).not.toBe(21);

    const { body: shown } = await page(changeId).expect(200);
    expect(shown).toMatchObject({
      ...{ application: 'Claude Code', isDone: false },
      sentence: 'Đổi giới hạn và quyền tự làm của trợ lý AI',
      asked: expect.arrayContaining([{ label: 'Lãi tối thiểu (%)', value: '21' }]) as unknown,
    });
    const { body: wrong } = await approve(changeId, '000000').expect(400);
    expect(wrong).toMatchObject({ reason: 'WRONG_SECOND_FACTOR' });
    const code = await freshCode();
    await approve(changeId, code).expect(204);
    expect(await savedPercent()).toBe(21);
    // The application hears what happened, also when the person took their time, and the same code opens nothing else.
    expect(await confirm(changeId)).toMatchObject({ isError: false });
    await approve(await prepareGoal(22), code).expect(400);
    expect((await auditOf('adminMcp.run'))[0]).toMatchObject({ diff: { hasCode: true }, application: 'Claude Code' });
  });

  it('is only for the person of the connection, and only while that is open', async () => {
    token = await connect();
    const changeId = await prepareGoal(23);
    const somebody = signedInAs({ userId: await bed.addUser(), role: 'ADMIN', isOwner: true, hasStepUp: true });
    await page(changeId, somebody).expect(404);
    await approve(changeId, await freshCode(), somebody).expect(404);

    await bed.turn(false);
    await page(changeId).expect(403);
    await approve(changeId, await freshCode()).expect(403);
    await bed.turn(true);
    expect(await savedPercent()).not.toBe(23);
  });

  it('does nothing after a no', async () => {
    const changeId = await prepareGoal(24);
    await bed.http().post(`${CHANGES}/${changeId}/refuse`).set(bed.owner).expect(204);
    await approve(changeId, await freshCode()).expect(404);
    expect((await confirm(changeId)).text).toContain('This confirmation is over');
    expect(await savedPercent()).not.toBe(24);
  });

  it('opens the page by itself where the application can', async () => {
    const changeId = await prepareGoal(25);
    const ask = async (params: object = {}) => {
      const { text } = await bed
        .http()
        .post('/api/mcp/admin')
        .set({ Accept: 'application/json, text/event-stream', Authorization: `Bearer ${token}` })
        .set({ 'MCP-Protocol-Version': '2026-07-28', 'Mcp-Method': 'tools/call', 'Mcp-Name': 'confirm_change' })
        .send({
          ...{ jsonrpc: '2.0', id: 1, method: 'tools/call' },
          params: {
            ...{ name: 'confirm_change', arguments: { changeId }, ...params },
            _meta: {
              'io.modelcontextprotocol/protocolVersion': '2026-07-28',
              'io.modelcontextprotocol/clientInfo': { name: 'test', version: '1' },
              'io.modelcontextprotocol/clientCapabilities': { elicitation: { url: {} } },
            },
          },
        });
      return text;
    };
    const asked = await ask();
    expect(asked).toContain('"mode":"url"');
    expect(asked).toContain(`/admin/ai/connections/confirm/${changeId}`);
    const again = await ask({ inputResponses: { code: { action: 'accept' } } });
    expect(again).toContain('has not confirmed it yet');
  });

  it('stops after too many wrong codes', async () => {
    const changeId = await prepareGoal(26);
    let last = 400;
    for (let count = 0; count < 12 && last === 400; count += 1) ({ status: last } = await approve(changeId, '000000'));
    expect(last).toBe(429);
    await approve(changeId, await freshCode()).expect(429);
    expect(await savedPercent()).not.toBe(26);
  });
});
