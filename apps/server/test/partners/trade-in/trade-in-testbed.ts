import { randomUUID } from 'node:crypto';
import { CommandBus } from '@nestjs/cqrs';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import { expect } from 'vitest';
import { OBJECT_STORAGE } from '#common/application/object-storage.interface.js';
import type { IBuybackView } from '#modules/partners/trade-in/application/buybacks/queries/buyback.view.js';
import type { IPawnView } from '#modules/partners/trade-in/application/pawns/queries/pawn.view.js';
import type { TradeInEvidencePurpose } from '#modules/partners/trade-in/application/shared/ports/evidence.store.interface.js';
import { combinationKey } from '#modules/catalog/conditions/policies/condition-tree.policy.js';
import type { ItemType } from '#modules/partners/trade-in/domain/condition-cases/condition-case.policy.js';
import { DAY_MS, type IPawnPolicy } from '#modules/partners/trade-in/domain/pawns/pawn-interest.policy.js';
import type { IPawnProps } from '#modules/partners/trade-in/domain/pawns/pawn.entity.js';
import { ConfirmRefundCommand } from '#modules/sales/refunds/application/commands/confirm-refund/confirm-refund.command.js';
import { TRANSFER_PHOTO_STORE } from '#modules/sales/refunds/application/ports/transfer-photo.store.interface.js';
import { FakeTransferPhotoStore } from '#test/fakes/fake-transfer-photo.store.js';
import { InMemoryObjectStorage } from '#test/fakes/in-memory-object.storage.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { startApi } from '#test/support/test-apps.js';

type Actor = Record<string, string>;

export const ADMIN_ID = 9;
export const FINANCE_ID = 10;
export const COMPLIANCE_ID = 11;
export const admin = signedInAs({ userId: ADMIN_ID, role: 'ADMIN' });
export const finance = signedInAs({ userId: FINANCE_ID, role: 'ADMIN', scopes: ['finance'] });
export const compliance = signedInAs({ userId: COMPLIANCE_ID, role: 'ADMIN', scopes: ['compliance'] });
/** A second person for refunds; also one person with every scope. */
export const owner = signedInAs({ userId: ADMIN_ID, role: 'ADMIN', isOwner: true, scopes: ['finance', 'compliance'] });
/** Staff never handle units or money of customers, whatever scopes they have. */
export const staff = signedInAs({ userId: 8, role: 'STAFF', scopes: ['finance', 'compliance'] });
export const customer = (userId: number) => signedInAs({ userId, role: 'USER' });

const MODEL_CODE = 'MG-MAU-01';
export const asset = {
  name: 'MG Strike Freedom mẫu',
  modelCode: MODEL_CODE,
  version: 'Bản thường',
  assemblyState: 'assembled',
  boxCondition: 'Không còn hộp',
  accessories: 'Đủ đế',
  defects: 'Xước nhẹ khiên',
  repairHistory: 'Chưa sửa',
} as const;

export const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS);

export const PAWN_POLICY: IPawnPolicy = {
  calculation: 'compound_0_3_v2',
  cashFlowClock: 'elapsed_24h_periods',
  legalMode: 'approved',
  approvalType: 'owner_rate_0_3',
  legalReference: 'QD-MAU-01',
  legalApprovedBy: ADMIN_ID,
  dailyRateBasisPoints: 30,
  dayCount: 'completed_days',
  rounding: 'nearest',
  graceDays: 2,
  interestStopEvent: 'verified_repayment',
};

/** A contract from before the compound rule: simple interest of 0.03% a day. */
const OLD_PAWN_POLICY: IPawnPolicy = {
  legalMode: 'approved',
  legalReference: 'QD-CU-01',
  legalApprovedBy: ADMIN_ID,
  dailyRateBasisPoints: 3,
  dayCount: 'completed_days',
  rounding: 'ceil',
  graceDays: 2,
  interestStopEvent: 'asset_handback',
};

export interface IProductInput {
  readonly familyId?: number | null;
  readonly itemType?: ItemType;
  readonly conditionNodeIds?: readonly number[];
  /** S; `null`: none. */
  readonly sellingPriceVnd?: number | null;
  /** S of a used unit; `null`: staff entered none. */
  readonly preownedPriceVnd?: number | null;
  readonly listPriceVnd?: number;
  readonly isPriceApproved?: boolean;
  readonly stock?: number;
  readonly isArchived?: boolean;
  readonly modelCode?: string;
  readonly partnerId?: number | null;
}

export interface ISaleInput {
  readonly priceVnd?: number;
  /** `receipt`: a deposit and money at delivery; `prepayment`: everything before; `null`: not paid. */
  readonly paidBy?: 'receipt' | 'prepayment' | null;
  /** Another product in the same order, at this price. */
  readonly otherLineVnd?: number;
  readonly discountVnd?: number;
}

/** The api on a real database, with three admins, a model, its conditions and helpers for the steps of a request. */
export const createTradeInTestbed = async () => {
  const transferPhotos = new FakeTransferPhotoStore();
  const app = await startApi({
    override: (builder) =>
      builder
        .overrideProvider(TRANSFER_PHOTO_STORE)
        .useValue(transferPhotos)
        .overrideProvider(OBJECT_STORAGE)
        .useValue(new InMemoryObjectStorage()),
  });
  const sequelize = app.get(Sequelize);
  const run = (sql: string, replacements: Record<string, unknown> = {}) => sequelize.query(sql, { replacements });
  const select = <T extends object>(sql: string, replacements: Record<string, unknown> = {}) =>
    sequelize.query<T>(sql, { replacements, type: QueryTypes.SELECT });
  const insert = async (sql: string, replacements: Record<string, unknown> = {}): Promise<number> => {
    const [row] = await select<{ id: number }>(`${sql} RETURNING id`, replacements);
    return row!.id;
  };

  const addUser = async (id: number, role = 'USER') => {
    await run(
      `INSERT INTO identity."user" (id, email, password_hash, first_name, last_name, phone, role, created_at, updated_at)
       VALUES (:id, :id || '@test.example', '-', 'Mẫu', 'Khách', '0900000000', :role, now(), now())`,
      { id, role },
    );
    return id;
  };
  for (const id of [ADMIN_ID, FINANCE_ID, COMPLIANCE_ID]) await addUser(id, 'ADMIN');
  let nextUserId = 100;
  const newCustomer = () => addUser(nextUserId++);

  // The catalog

  const addFamily = (modelCode = MODEL_CODE) =>
    insert(
      `INSERT INTO products.model_family (identity_key, name, brand_name, model_code, identity, created_at, updated_at)
       VALUES (:key, 'MG Strike Freedom mẫu', 'Hãng mẫu', :modelCode, cast(:identity AS jsonb), now(), now())`,
      {
        key: randomUUID(),
        modelCode,
        identity: JSON.stringify({
          name: 'MG Strike Freedom mẫu',
          brandName: 'Hãng mẫu',
          modelCode,
          scale: '1/100',
          description: 'Mô tả chung',
          descriptionEn: null,
          descriptionVi: null,
          categoryId: null,
          weight: null,
          dimensions: null,
          packaging: null,
        }),
      },
    );
  const addCondition = (name: string, parentId: number | null = null, selectable = true) =>
    insert(
      `INSERT INTO products.condition_node (parent_id, key, name_vi, name_en, selectable, created_at, updated_at)
       VALUES (:parentId, :key, :name, :name, :selectable, now(), now())`,
      { parentId, key: randomUUID(), name, selectable },
    );
  const addProduct = (input: IProductInput = {}) => {
    const { familyId = null, itemType = 'new', conditionNodeIds = [], sellingPriceVnd = 2_500_000 } = input;
    const { stock = 0, isArchived = false, isPriceApproved = true, partnerId = null } = input;
    return insert(
      `INSERT INTO products.product
         (uuid, slug, name, sku, brand_name, model_code, condition, item_type_key, model_family_id, condition_node_ids,
          combination_key, price_vnd, pricing_reference_member_vnd, pricing_reference_preowned_vnd,
          target_price_approved_at, stock, image_url, is_archived, listing_status, partner_id, created_at, updated_at)
       VALUES (gen_random_uuid(), :key, 'MG Strike Freedom mẫu', :key, 'Hãng mẫu', :modelCode, :itemType, :itemType,
          :familyId, cast(:nodes AS jsonb), :combinationKey, :listPriceVnd, :sellingPriceVnd,
          :preownedPriceVnd, CASE WHEN :isPriceApproved THEN now() END, :stock, '/uploads/mau.webp', :isArchived,
          CASE WHEN :isArchived THEN 'draft' ELSE 'published' END, :partnerId, now(), now())`,
      {
        key: randomUUID(),
        modelCode: input.modelCode ?? MODEL_CODE,
        itemType,
        familyId,
        nodes: JSON.stringify(conditionNodeIds),
        combinationKey:
          familyId === null
            ? null
            : combinationKey({ partnerId: null, modelFamilyId: familyId, itemType, conditionNodeIds }),
        listPriceVnd: input.listPriceVnd ?? 2_777_778,
        sellingPriceVnd,
        preownedPriceVnd: input.preownedPriceVnd ?? null,
        isPriceApproved,
        stock,
        isArchived,
        partnerId,
      },
    );
  };
  const productOf = async (id: number) => {
    const [product] = await select<Record<string, unknown>>('SELECT * FROM products.product WHERE id = :id', { id });
    return product!;
  };
  /** A new model with its product; `sellingPriceVnd` is S. */
  const addModel = async (input: IProductInput = {}) => {
    const familyId = await addFamily(input.modelCode);
    return { familyId, productId: await addProduct({ familyId, ...input }) };
  };

  // Requests over HTTP

  const post = (path: string, actor: Actor, body: object, key: string = randomUUID()) =>
    request(app.getHttpServer())
      .post(`/api/v1/${path}`)
      .set({ ...actor, 'Idempotency-Key': key })
      .send(body);
  const get = (path: string, actor: Actor) => request(app.getHttpServer()).get(`/api/v1/${path}`).set(actor);
  /** Sends a step for the version that is stored now, and expects it to work. */
  const step = async <T extends object>(path: string, actor: Actor, version: number, body: object): Promise<T> => {
    const answer = await post(path, actor, { expectedVersion: version, ...body });
    expect(answer.body).not.toHaveProperty('reason');
    expect(answer.status).toBe(200);
    return answer.body as T;
  };

  const stockMovementsOf = (cause: string, causeId: number) =>
    sequelize.query(
      `SELECT product_id AS "productId", quantity_change AS "change" FROM inventory.stock_movement
        WHERE cause = :cause AND cause_id = :causeId`,
      { replacements: { cause, causeId }, type: QueryTypes.SELECT },
    );

  const addEvidence = (
    ownerUserId: number,
    purpose: TradeInEvidencePurpose,
    { mimeType = 'image/webp', sha256 = '' } = {},
  ) =>
    insert(
      `INSERT INTO media.media_object
         (uploaded_by_user_id, purpose, upload_id, key, original_name, mime_type, size_bytes, sha256)
       VALUES (:ownerUserId, :purpose, gen_random_uuid(), :key, 'tep-mau', :mimeType, 100, :sha256)`,
      { ownerUserId, purpose, key: randomUUID(), mimeType, sha256: sha256 || randomUUID() },
    );
  const addPhotos = (ownerUserId: number, purpose: 'buyback' | 'pawn', count = 3) =>
    Promise.all(Array.from({ length: count }, () => addEvidence(ownerUserId, purpose)));

  const approvePolicy = (name: 'buyback' | 'pawn', settings: object = {}) =>
    run(
      `INSERT INTO policies.commerce_policy (name, version, settings, approved_by_user_id, reason, created_at)
       SELECT :name, coalesce(max(version), 0) + 1, cast(:settings AS jsonb), :adminId, 'test', now()
         FROM policies.commerce_policy WHERE name = :name`,
      { name, settings: JSON.stringify(settings), adminId: ADMIN_ID },
    );

  // Buyback

  const buybackBody = async (userId: number, changed: object = {}) => ({
    asset,
    evidenceIds: [
      ...(await addPhotos(userId, 'buyback')),
      await addEvidence(userId, 'buyback', { mimeType: 'video/mp4' }),
    ],
    confirmations: true,
    ...changed,
  });
  const submitBuyback = async (userId: number, changed: object = {}): Promise<IBuybackView> => {
    const answer = await post('buyback', customer(userId), await buybackBody(userId, changed));
    expect(answer.status).toBe(201);
    return answer.body as IBuybackView;
  };
  type BuybackRef = Pick<IBuybackView, 'id' | 'version' | 'userId'>;
  const buybackAct = ({ id, version, userId }: BuybackRef, body: object) =>
    step<IBuybackView>(`buyback/${id}/actions`, customer(userId), version, body);
  const buybackStaff = ({ id, version }: BuybackRef, body: object, route = 'actions') =>
    step<IBuybackView>(`admin/buyback/${id}/${route}`, admin, version, body);
  /** Until the unit is in the shop and inspected. */
  const inspectBuyback = async (submitted: IBuybackView, firstOfferVnd?: number): Promise<IBuybackView> => {
    const quoted = await buybackStaff(submitted, {
      action: 'preliminary_offer',
      details: 'Theo ảnh',
      ...(firstOfferVnd !== undefined && { amountVnd: firstOfferVnd }),
    });
    const sent = await buybackAct(quoted, { action: 'send_item', inboundReference: 'VD-001', inboundCod: false });
    return buybackStaff(sent, { action: 'received', details: 'Đúng như ảnh', handoverVerified: true });
  };
  const offerFinal = async (inspected: IBuybackView, changed: object = {}): Promise<IBuybackView> =>
    buybackStaff(inspected, {
      action: 'final_offer',
      details: 'Sau kiểm hàng',
      inspectionEvidenceIds: [await addEvidence(ADMIN_ID, 'buyback_inspection', { mimeType: 'video/mp4' })],
      ...changed,
    });

  // Pawn

  const pawnBody = async (userId: number, changed: object = {}) => ({
    asset,
    evidenceIds: await addPhotos(userId, 'pawn'),
    ...changed,
  });
  const submitPawn = async (userId: number, changed: object = {}): Promise<IPawnView> => {
    const answer = await post('pawn', customer(userId), await pawnBody(userId, changed));
    expect(answer.status).toBe(201);
    return answer.body as IPawnView;
  };
  type PawnRef = Pick<IPawnView, 'id' | 'version' | 'userId'>;
  const pawnAct = ({ id, version, userId }: PawnRef, body: object, route = 'actions') =>
    step<IPawnView>(`pawn/${id}/${route}`, customer(userId), version, body);
  const pawnStaff = ({ id, version }: PawnRef, body: object, actor = admin, route = 'actions') =>
    step<IPawnView>(`admin/pawn/${id}/${route}`, actor, version, body);
  const pawnProof = async (staffId = ADMIN_ID) => ({ evidenceIds: [await addEvidence(staffId, 'pawn')] });
  let reference = Date.now();
  const newReference = () => `TEST-${reference++}`;
  const transfer = (amountVnd: number, externalReference = newReference()) => ({
    amountVnd,
    externalReference,
    details: 'Đã thấy trên sao kê',
    moneyVerified: true,
  });
  const QUOTE = {
    action: 'quote',
    appraisalVnd: 2_000_000,
    principalVnd: 1_400_000,
    termDays: 30,
    details: 'Nội dung hợp đồng mẫu',
    disposalAfterGrace: true,
  };
  /** A signed contract with the unit in the shop, not paid out yet. */
  const pawnInCustody = async (userId: number, productId: number, terms: object = {}): Promise<IPawnView> => {
    const submitted = await submitPawn(userId, { referenceProductId: productId });
    const quoted = await pawnStaff(submitted, { ...QUOTE, ...terms });
    const accepted = await pawnAct(quoted, {
      action: 'accept',
      termsAccepted: true,
      disposalTermsAccepted: quoted.terms!.disposalAfterGrace,
    });
    const scan = await addEvidence(userId, 'pawn');
    const signed = await pawnAct(accepted, { action: 'attach_contract', evidenceIds: [scan] });
    const confirmed = await pawnStaff(signed, {
      action: 'confirm_contract',
      contractReference: `HD-${signed.id}`,
      bilateralSignatureVerified: true,
    });
    const verified = await pawnStaff(confirmed, {
      action: 'verify_documents',
      details: 'CCCD và hoá đơn khớp',
      identityVerified: true,
      ownershipVerified: true,
      ...(await pawnProof()),
    });
    return pawnStaff(verified, {
      action: 'receive_asset',
      custodyReference: `KHO-${signed.id}`,
      details: 'Khớp hợp đồng',
      handoverVerified: true,
      conditionMatchesAgreement: true,
    });
  };
  const payPawn = (
    pawn: PawnRef,
    route: 'disbursement' | 'redemption' | 'extension-credit',
    amountVnd: number,
    externalReference?: string,
  ) => pawnStaff(pawn, transfer(amountVnd, externalReference), finance, route);
  const activePawn = async (userId: number, productId: number, terms: object = {}): Promise<IPawnView> => {
    const pawn = await pawnInCustody(userId, productId, terms);
    return payPawn(pawn, 'disbursement', pawn.terms!.principalVnd);
  };

  /** A contract as it is stored, for states that take weeks to reach. */
  const addContract = async (userId: number, changed: Partial<Record<keyof IPawnProps, unknown>> = {}) => {
    const row: Record<string, unknown> = {
      status: 'disposed',
      governance: {
        identityVerified: true,
        ownershipVerified: true,
        titleTransfer: { by: COMPLIANCE_ID, at: daysAgo(1).toISOString(), reference: 'GIAY-CHUYEN-QUYEN' },
      },
      terms: {
        appraisalVnd: 2_000_000,
        principalVnd: 1_400_000,
        termDays: 30,
        contractText: 'Hợp đồng đã ký',
        disposalAfterGrace: true,
        policyVersion: 1,
        policy: OLD_PAWN_POLICY,
      },
      contractReference: randomUUID(),
      custodyReference: randomUUID(),
      custodyAt: daysAgo(36),
      disbursedAt: daysAgo(35),
      dueAt: daysAgo(5),
      disposedAt: daysAgo(1),
      productId: null,
      ...changed,
    };
    const { status, governance, terms, contractReference, custodyReference, custodyAt } = row;
    const { disbursedAt, dueAt, disposedAt, productId } = row;
    return insert(
      `INSERT INTO trade_in.pawn_contract
         (user_id, request_key, request_digest, asset, status, governance, terms, contract_reference, custody_reference,
          custody_at, disbursed_at, due_at, disposed_at, product_id, created_at, updated_at)
       VALUES (:userId, :key, '-', cast(:asset AS jsonb), :status, cast(:governance AS jsonb), cast(:terms AS jsonb),
          :contractReference, :custodyReference, :custodyAt, :disbursedAt, :dueAt, :disposedAt, :productId, now(), now())`,
      {
        userId,
        key: randomUUID(),
        asset: JSON.stringify(asset),
        status,
        governance: JSON.stringify(governance),
        terms: JSON.stringify(terms),
        contractReference,
        custodyReference,
        custodyAt,
        disbursedAt,
        dueAt,
        disposedAt,
        productId,
      },
    );
  };
  const pawnOf = async (id: number): Promise<IPawnView> => (await get(`admin/pawn/${id}`, admin)).body as IPawnView;
  const buybackOf = async (id: number): Promise<IBuybackView> =>
    (await get(`admin/buyback/${id}`, admin)).body as IBuybackView;

  /** A delivered order that sold this product. */
  const addSale = async (productId: number, input: ISaleInput = {}) => {
    const { priceVnd = 1_800_000, paidBy = 'receipt', otherLineVnd, discountVnd = 0 } = input;
    const subtotalVnd = priceVnd + (otherLineVnd ?? 0);
    const totalVnd = subtotalVnd - discountVnd;
    const prepaidVnd = paidBy === 'prepayment' ? totalVnd : 200_000;
    const orderId = await insert(
      `INSERT INTO orders."order"
         (status, payment_status, subtotal_vnd, discount_vnd, total_vnd, prepaid_vnd, recipient_name, phone, address,
          city, created_at, updated_at)
       VALUES ('DELIVERED', :paymentStatus, :subtotalVnd, :discountVnd, :totalVnd, :prepaidVnd, '-', '-', '-', '-',
          now(), now())`,
      { paymentStatus: paidBy ? 'PAID' : 'PENDING', subtotalVnd, discountVnd, totalVnd, prepaidVnd },
    );
    const addLine = (soldId: number, unitPriceVnd: number) =>
      insert(
        `INSERT INTO orders.order_item
           (order_id, product_id, product_name, image_url, quantity, unit_price_vnd, created_at, updated_at)
         VALUES (:orderId, :soldId, '-', '-', 1, :unitPriceVnd, now(), now())`,
        { orderId, soldId, unitPriceVnd },
      );
    const orderItemId = await addLine(productId, priceVnd);
    if (otherLineVnd !== undefined) await addLine(await addProduct(), otherLineVnd);
    await run(
      `INSERT INTO payments.order_prepayment (order_id, kind, amount_vnd, external_reference, reason)
       VALUES (:orderId, 'receipt', :prepaidVnd, :reference, '-')`,
      { orderId, prepaidVnd, reference: newReference() },
    );
    if (paidBy === 'receipt')
      await run(
        `INSERT INTO payments.order_receipt (order_id, amount_vnd, external_reference, actor_user_id, reason)
         VALUES (:orderId, :amountVnd, :reference, :adminId, '-')`,
        { orderId, amountVnd: totalVnd - prepaidVnd, reference: newReference(), adminId: ADMIN_ID },
      );
    return { orderId, orderItemId };
  };
  /** The buyer got this much of the goods back. */
  const addOrderRefund = (orderId: number, orderItemId: number | null, merchandiseVnd: number) =>
    run(
      `INSERT INTO payments.order_refund
         (order_id, actor_user_id, external_reference, merchandise_vnd, reason, line_refunds, created_at)
       VALUES (:orderId, :adminId, :reference, :merchandiseVnd, '-', cast(:lines AS jsonb), now())`,
      {
        orderId,
        adminId: ADMIN_ID,
        reference: newReference(),
        merchandiseVnd,
        lines: orderItemId === null ? null : JSON.stringify([{ orderItemId, merchandiseVnd }]),
      },
    );

  /** Another admin approves the refund, and the bank reports that it was paid. */
  const payRefund = async (refundId: number, amountVnd: number) => {
    const decided = await post(`admin/refunds/${refundId}/decision`, owner, {
      isApproved: true,
      reason: 'Đã đối chiếu',
      expectedVersion: 0,
    });
    expect(decided.status).toBe(200);
    const { accountHash } = decided.body as { accountHash: string };
    const payout = {
      isSucceeded: true,
      amountVnd,
      accountHash,
      externalReference: newReference(),
      eventId: `event-${refundId}`,
    };
    await app.get(CommandBus).execute(new ConfirmRefundCommand(refundId, payout, 'bank_signature'));
  };

  /** The owner paid the refund by hand, as the shop does by default. */
  const payRefundByHand = (refundId: number, actor = owner) =>
    post(`admin/refunds/${refundId}/confirmation`, actor, {
      externalReference: newReference(),
      photoIds: [transferPhotos.upload(ADMIN_ID)],
    });

  /** The events in the outbox since the last call: only what was committed, the oldest first. */
  const takeEvents = async (): Promise<object[]> => {
    const rows = await select<{ topic: string; payload: object }>(
      'SELECT topic, payload FROM outbox.messages ORDER BY seq',
    );
    await run('TRUNCATE outbox.messages');
    return rows.map(({ topic, payload }) => ({ type: topic, ...payload }));
  };

  return {
    app,
    run,
    select,
    post,
    get,
    newCustomer,
    addFamily,
    addCondition,
    addProduct,
    addModel,
    productOf,
    addEvidence,
    stockMovementsOf,
    addPhotos,
    approvePolicy,
    buybackBody,
    submitBuyback,
    buybackAct,
    buybackStaff,
    buybackOf,
    inspectBuyback,
    offerFinal,
    pawnBody,
    submitPawn,
    pawnAct,
    pawnStaff,
    pawnProof,
    pawnOf,
    pawnInCustody,
    activePawn,
    payPawn,
    transfer,
    newReference,
    addContract,
    addSale,
    addOrderRefund,
    payRefund,
    payRefundByHand,
    takeEvents,
  };
};
export type TradeInTestbed = Awaited<ReturnType<typeof createTradeInTestbed>>;
