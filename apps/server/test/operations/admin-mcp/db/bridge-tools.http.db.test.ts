import type { Request } from 'express';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { OperationCatalogue } from '#modules/operations/api-bridge/index.js';
import { areaToolOf } from '#modules/operations/api-bridge/policies/area.policy.js';
import { SCOPES_OF } from '#modules/operations/connections/index.js';
import { addOrder } from '#test/fakes/order-rows.js';
import { addProduct } from '#test/fakes/product-rows.js';
import { insertRow } from '#test/support/insert-row.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { type ConnectionsTestbed, createConnectionsTestbed, SHOP } from '../../connections/connections-testbed.js';

const CUSTOMER = { recipient_name: 'Trần Thị Bí Mật', phone: '0987654321', address: '12 Ngõ Kín', note: 'Gọi trước' };
const SECRETS = [...Object.values(CUSTOMER), 'bimat@example.com'];
const WITHOUT_PERSONAL = SCOPES_OF.admin.filter((scope) => scope !== 'customers:read');

interface IRead {
  readonly isError: boolean;
  readonly text: string;
  readonly body: Readonly<Record<string, unknown>> & { readonly answer: never };
}

let bed: ConnectionsTestbed;
let everything: string;
let withoutPersonal: string;
let onlyProducts: string;
let orderId: number;
let photoId: number;

const call = async (token: string, name: string, input: object): Promise<IRead> => {
  const { text } = await bed.callTool(token, name, { input }).expect(200);
  const { result } = JSON.parse(/^data: (\{.*)$/m.exec(text)?.[1] ?? text) as {
    result: { isError?: boolean; content: { text: string }[] };
  };
  const said = result.content[0]!.text;
  return {
    isError: result.isError === true,
    text: said,
    body: said.startsWith('{') ? (JSON.parse(said) as IRead['body']) : { answer: undefined as never },
  };
};
/** With the tool of its area. */
const read = (token: string, operation: string, input: object = {}) => {
  const known = bed.app.get(OperationCatalogue, { strict: false }).all('admin').get(operation);
  return call(token, areaToolOf('admin', known?.area ?? null, 'read'), { operation, input });
};
const connect = async (scopes: readonly string[], actor?: Record<string, string>) => {
  const { access_token: token } = await bed.connect({ scopes: [...scopes], ...(actor && { actor }) });
  return token;
};

beforeAll(async () => {
  bed = await createConnectionsTestbed();
  const { sequelize } = bed;
  const customerId = await insertRow(sequelize, 'identity."user"', {
    ...{ email: 'bimat@example.com', password_hash: '-', first_name: 'Trần Thị', last_name: 'Bí Mật' },
    ...{ created_at: new Date(), updated_at: new Date() },
  });
  ({ id: orderId } = await addOrder(sequelize, [await addProduct(sequelize, {})], {
    user_id: customerId,
    ...CUSTOMER,
  }));
  photoId = await insertRow(sequelize, 'media.media_object', {
    ...{ upload_id: '7f3d1a52-6f0e-4a39-9d0c-1f2f3a4b5c6d', key: 'a-photo', purpose: 'return_evidence' },
    ...{ original_name: 'a.jpg', mime_type: 'image/jpeg', size_bytes: 1, sha256: 'a' },
    uploaded_by_user_id: customerId,
  });
  everything = await connect(SCOPES_OF.admin);
  withoutPersonal = await connect(WITHOUT_PERSONAL);
  onlyProducts = await connect(['products:read']);
});
afterAll(() => bed.app.close());

it('finds an operation and says what it takes', async () => {
  const { body } = await call(everything, 'find_operation', { words: 'one order' });
  expect(body.found).toContainEqual(
    expect.objectContaining({
      operation: 'AdminOrder.get',
      area: 'orders',
      inputs: { orderId: expect.objectContaining({ isRequired: true }) as unknown },
    }),
  );
  // Without the right the application hears it before it asks.
  const { body: narrow } = await call(onlyProducts, 'find_operation', { words: 'one order' });
  expect(narrow.found).toContainEqual(expect.objectContaining({ operation: 'AdminOrder.get', isAllowed: false }));
});

it('answers what the admin site answers', async () => {
  const { body } = await read(everything, 'AdminOrder.get', { orderId });
  const site = await bed.http().get(`/api/v1/admin/orders/${orderId}`).set(bed.owner).expect(200);
  expect(body.answer).toEqual(site.body);
  expect(body.answer).toMatchObject({ recipientName: CUSTOMER.recipient_name, phone: CUSTOMER.phone });
  expect(body.note).not.toContain('customers:read');
});

it('reads an area only with its own tool, so that a person can block one of them', async () => {
  const { body } = await call(everything, 'find_operation', { words: 'one order' });
  expect(body.found).toContainEqual(expect.objectContaining({ operation: 'AdminOrder.get', runWith: 'read_orders' }));
  const wrong = await call(everything, 'read_products', { operation: 'AdminOrder.get', input: { orderId } });
  expect(wrong).toMatchObject({ isError: true });
  expect(wrong.text).toContain('Use read_orders');
  expect(wrong.text).not.toContain(CUSTOMER.phone);
});

it('tells an application that still knows the tools of before what to do', async () => {
  for (const tool of ['read_shop', 'change_shop', 'confirm_change']) {
    const { isError, text } = await call(everything, tool, { operation: 'AdminOrder.get', input: { orderId } });
    expect(isError).toBe(true);
    expect(text).toContain('refresh the tools of this connection');
  }
});

it('hides who the customer is until an admin allows it', async () => {
  for (const [operation, input] of [
    ['AdminOrder.get', { orderId }],
    ['AdminOrder.list', { perPage: 5 }],
    ['AdminAccount.list', { perPage: 50 }],
  ] as const) {
    const { text, isError, body } = await read(withoutPersonal, operation, input);
    expect(isError).toBe(false);
    for (const secret of SECRETS) expect(text).not.toContain(secret);
    expect(text).toContain('[ẩn]');
    expect(body.note).toContain('customers:read');
  }
  const refused = await read(withoutPersonal, 'DirectSale.findCustomers', { q: 'bimat' });
  expect(refused).toMatchObject({ isError: true });
  expect(refused.text).toContain('it lacks customers:read');
  expect((await read(everything, 'DirectSale.findCustomers', { q: 'bimat' })).text).toContain('bimat@example.com');
});

it('refuses an area the admin did not allow, and not what everybody may read', async () => {
  const refused = await read(onlyProducts, 'AdminOrder.get', { orderId });
  expect(refused).toMatchObject({ isError: true });
  expect(refused.text).toContain('it lacks orders:read');
  expect((await bed.callTool(onlyProducts, 'list_orders')).status).toBe(403);
  expect(await read(onlyProducts, 'AdminCategories.list')).toMatchObject({ isError: false });
  expect(await read(onlyProducts, 'Sales.list')).toMatchObject({ isError: false });
});

it('passes on the query, and what the route refuses', async () => {
  const { body } = await read(everything, 'AdminOrder.list', { status: ['CANCELLED', 'SHIPPED'], perPage: 3 });
  expect(body.answer).toMatchObject({ perPage: 3, total: 0 });
  expect(await read(everything, 'AdminOrder.get', { orderId: 999_999 })).toMatchObject({
    isError: true,
    body: { code: 'not_found' },
  });
  expect(await read(everything, 'AdminOrder.list', { perPage: -1 })).toMatchObject({
    isError: true,
    body: { code: 'invalid_request' },
  });
});

it('says what is wrong with an input before it asks', async () => {
  const wrong = await read(everything, 'AdminOrder.get', { id: orderId });
  expect(wrong.text).toContain('AdminOrder.get does not know id. AdminOrder.get needs orderId. Its inputs: orderId.');
  expect((await read(everything, 'AdminOrder.look')).text).toContain('There is no operation "AdminOrder.look"');
  expect((await read(everything, 'AdminScope.assign', { userId: 1 })).text).toContain('There is no operation');
  expect((await read(everything, 'AdminOrder.confirm', { orderId })).text).toContain('Use prepare_change');
  // A value stays one part of the path, or the answer of another route would come under the name of this one.
  for (const batchId of ['..', '.', ''])
    expect((await read(everything, 'PrintCenter.labels', { batchId })).text).toContain('batchId is no');
  expect(await read(everything, 'AdminOrder.get', { orderId: '../accounts' })).toMatchObject({
    isError: true,
    body: { code: 'invalid_request' },
  });
});

it('gives a file as a link, for whoever may see it', async () => {
  const { body } = await read(everything, 'Upload.read', { fileId: photoId });
  expect(body.link).toMatch(/^https:\/\//);
  expect(await read(withoutPersonal, 'Upload.read', { fileId: photoId })).toMatchObject({ isError: true });
  expect(await read(everything, 'PrintCenter.labels', { batchId: 999 })).toMatchObject({
    isError: true,
    body: { code: 'not_found' },
  });
});

it('asks for less instead of an answer nobody can read', async () => {
  await bed.sequelize.query(
    `INSERT INTO audit.audit_event (occurred_at, actor_type, action, outcome, reason)
     SELECT now(), 'job', 'test.long', 'success', repeat('dài ', 250) FROM generate_series(1, 100)`,
  );
  const { isError, text } = await read(everything, 'AdminAuditEvents.list', { perPage: 100 });
  expect(isError).toBe(true);
  expect(text).toMatch(/has \d+ characters, too many to read\. Ask for less/);
  expect(await read(everything, 'AdminAuditEvents.list', { perPage: 5 })).toMatchObject({ isError: false });
});

it('may do what the person may do now, and nothing when they work here no more', async () => {
  const userId = await bed.addUser();
  const token = await connect(SCOPES_OF.admin, signedInAs({ userId, role: 'ADMIN', hasStepUp: true }));
  // Only an admin with the scope of the money may look at refunds.
  expect(await read(token, 'AdminRefund.list')).toMatchObject({
    isError: true,
    body: { reason: 'FINANCE_SCOPE_REQUIRED' },
  });
  await bed.sequelize.query(`UPDATE identity."user" SET commerce_scopes = '["finance"]' WHERE id = :userId`, {
    replacements: { userId },
  });
  expect(await read(token, 'AdminRefund.list')).toMatchObject({ isError: false });
  await bed.sequelize.query(`UPDATE identity."user" SET role = 'USER' WHERE id = :userId`, {
    replacements: { userId },
  });
  expect((await bed.callTool(token, 'read_orders', { input: { operation: 'AdminOrder.list' } })).status).toBe(401);
});

it('counts for the limits of the connection, not for the address of this server', async () => {
  const requests: Request[] = [];
  const remember = (request: Request) => requests.push(request);
  const server = bed.app.getHttpServer();
  server.on('request', remember);
  await read(everything, 'AdminOrder.get', { orderId });
  server.off('request', remember);
  const [inner] = requests.filter(({ originalUrl }) => originalUrl === `/api/v1/admin/orders/${orderId}`);
  expect(inner!.ip).toMatch(/^connection-\d+$/);

  // The id of that request was for that request only, and nobody can make one up.
  const id = inner!.get('x-acting-for')!;
  expect(id).toBeDefined();
  for (const known of [id, '00000000-0000-4000-8000-000000000000'])
    await bed.http().get(`/api/v1/admin/orders/${orderId}`).set('X-Acting-For', known).expect(401);
});

it('has links to the admin site for people', async () => {
  const { body } = await call(everything, 'get_order', { orderId });
  expect(body).toMatchObject({ url: `${SHOP}/admin/orders/${orderId}` });
});
