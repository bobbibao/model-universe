import { Injectable } from '@nestjs/common';
import { Op, QueryTypes, type WhereOptions } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { IPage } from '#common/application/page.interface.js';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { containsPattern } from '#database/folded-search.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import {
  type IAgentActionAudit,
  type IAgentActionRecord,
  type IAgentActionRepository,
  type IAgentActionSearch,
  type IAgentActionView,
  INCIDENT_PREFIX,
} from '../../../application/actions/ports/agent-action.repository.interface.js';
import type { IAgentAnswer, IAgentRequest } from '../../../domain/actions/agent-request.js';
import { AgentActionModel } from './agent-action.model.js';

/** Of the rules a write was held against; kept with it. */
const POLICY_VERSION = '2026-09-30';

/** A platform answers within a minute; after this nobody works on a pending action any more. */
const FORGOTTEN_AFTER_MS = 5 * 60_000;

// A key that is free, or whose action failed or was forgotten. A request that runs with it is waited for.
const OPEN = `
  INSERT INTO agent_gateway.agent_action AS known
         (idempotency_key, endpoint, request_hash, response_body, created_at, updated_at)
  VALUES (:idempotencyKey, :endpoint, :requestHash, '{}', now(), now())
  ON CONFLICT (idempotency_key) DO UPDATE
     SET endpoint = EXCLUDED.endpoint, request_hash = EXCLUDED.request_hash, status = 'applied', updated_at = now()
   WHERE known.status = 'failed' OR (known.status = 'pending' AND known.updated_at < :forgottenBefore)
  RETURNING id`;

const toRecord = (row: AgentActionModel): IAgentActionRecord => ({
  id: row.id as number,
  endpoint: row.endpoint,
  requestHash: row.requestHash,
  status: row.status,
  answer: row.responseBody,
  undo: row.undoData,
  revertedByKey: row.revertedByKey,
  isRunning: row.status === 'pending' && row.updatedAt >= new Date(Date.now() - FORGOTTEN_AFTER_MS),
});

const toView = (row: AgentActionModel): IAgentActionView => ({
  id: row.id as number,
  idempotencyKey: row.idempotencyKey,
  endpoint: row.endpoint,
  status: row.status,
  answer: row.responseBody,
  revertedByKey: row.revertedByKey,
  canRevert: row.status === 'applied' && row.undoData !== null,
  revertedAt: row.revertedAt,
  threadId: row.threadId,
  runId: row.runId,
  optionId: row.optionId,
  actionId: row.actionId,
  stepNo: row.stepNo,
  writeClass: row.writeClass,
  approvalMode: row.approvalMode,
  approverUserId: row.approverUserId,
  grantJti: row.grantJti,
  riskTier: row.riskTier,
  policyVersion: row.policyVersion,
  modelProfile: row.modelProfile,
  promptVersion: row.promptVersion,
  traceId: row.traceId,
  createdAt: row.createdAt as Date,
});

@Injectable()
export class SequelizeAgentActionRepository implements IAgentActionRepository {
  constructor(private readonly sequelize: Sequelize) {}

  async find(idempotencyKey: string): Promise<IAgentActionRecord | null> {
    const row = await AgentActionModel.findOne({ where: { idempotencyKey } });
    return row && toRecord(row);
  }

  async open(
    { idempotencyKey, endpoint, requestHash }: Pick<IAgentRequest, 'idempotencyKey' | 'endpoint' | 'requestHash'>,
    transaction: ITransaction,
  ): Promise<number | null> {
    const forgottenBefore = new Date(Date.now() - FORGOTTEN_AFTER_MS);
    const [row] = await this.sequelize.query<{ readonly id: number }>(OPEN, {
      replacements: { idempotencyKey, endpoint, requestHash, forgottenBefore },
      type: QueryTypes.SELECT,
      transaction: toSequelizeTransaction(transaction),
    });
    return row?.id ?? null;
  }

  async close(
    id: number,
    answer: IAgentAnswer,
    { context, traceId, status, undo, writeClass, approval, grant, adminId }: IAgentActionAudit,
    transaction: ITransaction,
  ): Promise<void> {
    const approver = Number(grant?.sub);
    await AgentActionModel.update(
      {
        ...context,
        responseBody: answer,
        status,
        // A forgotten action that is done again changes less the second time; the first way back is the right one.
        ...(undo && { undoData: undo }),
        writeClass,
        approvalMode: approval,
        approverUserId: adminId ?? (Number.isInteger(approver) ? approver : null),
        grantJti: grant?.jti ?? null,
        policyVersion: POLICY_VERSION,
        traceId,
      },
      { where: { id }, transaction: toSequelizeTransaction(transaction) },
    );
  }

  async finish(id: number, status: 'applied' | 'failed'): Promise<void> {
    await AgentActionModel.update({ status }, { where: { id, status: 'pending' } });
  }

  async lock(idempotencyKey: string, transaction: ITransaction): Promise<IAgentActionRecord | null> {
    const inTransaction = toSequelizeTransaction(transaction);
    const row = await AgentActionModel.findOne({
      where: { idempotencyKey },
      transaction: inTransaction,
      lock: inTransaction.LOCK.UPDATE,
    });
    return row && toRecord(row);
  }

  async listIncidentEndpoints(since: Date, transaction: ITransaction): Promise<string[]> {
    const rows = await AgentActionModel.findAll({
      attributes: ['endpoint'],
      where: {
        writeClass: 'protective',
        actionId: { [Op.startsWith]: INCIDENT_PREFIX },
        createdAt: { [Op.gt]: since },
      },
      transaction: toSequelizeTransaction(transaction),
    });
    return rows.map(({ endpoint }) => endpoint);
  }

  async markReverted(id: number, revertedByKey: string, transaction: ITransaction): Promise<void> {
    await AgentActionModel.update(
      { status: 'reverted', revertedByKey, revertedAt: new Date() },
      { where: { id }, transaction: toSequelizeTransaction(transaction) },
    );
  }

  async search({ writeClass, text, page, perPage }: IAgentActionSearch): Promise<IPage<IAgentActionView>> {
    const conditions: WhereOptions[] = [];
    if (writeClass) conditions.push({ writeClass });
    if (text !== undefined) {
      const contains = { [Op.iLike]: containsPattern(text) };
      conditions.push({ [Op.or]: [{ idempotencyKey: contains }, { endpoint: contains }, { threadId: contains }] });
    }
    const { rows, count } = await AgentActionModel.findAndCountAll({
      where: { [Op.and]: conditions },
      order: [['id', 'DESC']],
      limit: perPage,
      offset: (page - 1) * perPage,
    });
    return { items: rows.map(toView), page, perPage, total: count };
  }
}
