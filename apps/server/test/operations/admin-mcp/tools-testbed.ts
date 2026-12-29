import { randomUUID } from 'node:crypto';
import { listPriceVnd } from '@mu/domain';
import { addProduct } from '#test/fakes/product-rows.js';
import { insertRow } from '#test/support/insert-row.js';
import { createConnectionsTestbed, type Override } from '../connections/connections-testbed.js';

export interface IToolAnswer {
  readonly isError?: boolean;
  readonly content: readonly { readonly text: string }[];
  readonly structuredContent: Record<string, unknown> & {
    readonly changeId: number;
    readonly productId: number;
    readonly contentVersion: string;
    readonly isRepeated: boolean;
    readonly before: Record<string, unknown>;
    readonly after: Record<string, unknown>;
  };
}

/** What follows from S 1,000,000 VND. */
export const LIST_PRICE_VND = listPriceVnd(1_000_000);

/** A connected application, and products it works with. */
export const createToolsTestbed = async (options: { readonly override?: Override } = {}) => {
  const bed = await createConnectionsTestbed(options);
  let token = (await bed.connect()).access_token;
  const { sequelize } = bed;
  await sequelize.query(
    `INSERT INTO products.product_condition_type (key, name_vi, name_en, sku_suffix, created_at, updated_at)
     VALUES ('new', 'Mới', 'New', 'N', now(), now()), ('preowned', '2hand', 'Pre-owned', 'P', now(), now())
     ON CONFLICT DO NOTHING`,
  );
  const call = async (name: string, input: object = {}, by = token): Promise<IToolAnswer> => {
    const { text } = await bed.callTool(by, name, { input }).expect(200);
    return (JSON.parse(/^data: (\{.*)$/m.exec(text)?.[1] ?? text) as { result: IToolAnswer }).result;
  };
  /** With a key of its own, unless the test gives one. */
  const change = (name: string, input: object, by = token) =>
    call(name, { idempotencyKey: randomUUID(), ...input }, by);
  const read = async (productId: number) => (await call('get_shop_product', { productId })).structuredContent;
  /** On sale at S 1,000,000 VND, approved by nobody yet. */
  const addKit = async (columns: Readonly<Record<string, unknown>> = {}) => {
    const now = { created_at: new Date(), updated_at: new Date() };
    const familyId = await insertRow(sequelize, 'products.model_family', {
      ...{ identity_key: randomUUID(), name: 'MG Zeta', brand_name: 'Bandai', ...now },
    });
    return addProduct(sequelize, {
      ...{ model_family_id: familyId, name: 'MG Zeta', slug: randomUUID() },
      ...{ pricing_reference_member_vnd: 1_000_000, price_vnd: LIST_PRICE_VND, description_vi: 'Cũ', ...columns },
    });
  };
  const rowOf = async (productId: number) => {
    const [row] = await bed.readRows<Record<string, unknown>>('SELECT * FROM products.product WHERE id = :productId', {
      productId,
    });
    return row!;
  };
  const auditOf = (productId: number) =>
    bed.readRows<{ action: string; actor: number; diff: Record<string, unknown> }>(
      `SELECT action, actor_user_id AS actor, diff FROM audit.audit_event
        WHERE entity_type = 'product' AND entity_id = :productId ORDER BY id`,
      { productId: String(productId) },
    );
  /** The limits are for a connection, and some tests need many calls. */
  const connectAgain = async () => {
    token = (await bed.connect()).access_token;
  };
  return { ...bed, call, change, read, addKit, rowOf, auditOf, connectAgain };
};
export type ToolsTestbed = Awaited<ReturnType<typeof createToolsTestbed>>;
