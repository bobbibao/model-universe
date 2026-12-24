import { Injectable } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { ISopChecklist } from '../../application/ports/sop-checklist.interface.js';

/** Until the shipping module offers it, the gateway writes the steps into its table. */
@Injectable()
export class SequelizeSopChecklist implements ISopChecklist {
  constructor(private readonly sequelize: Sequelize) {}

  async add(
    { sopId, texts, agentActionId }: Parameters<ISopChecklist['add']>[0],
    transaction: ITransaction,
  ): Promise<number[]> {
    const rows = await this.select(
      `INSERT INTO shipping.sop_checklist_item (sop_id, text, agent_action_id, created_at, updated_at)
       SELECT :sopId, step.text, :agentActionId, now(), now()
         FROM jsonb_array_elements_text(CAST(:texts AS jsonb)) WITH ORDINALITY AS step (text, position)
        ORDER BY step.position
       RETURNING id`,
      { sopId, agentActionId, texts: JSON.stringify(texts) },
      transaction,
    );
    return rows.map(({ id }) => id);
  }

  async remove(itemIds: readonly number[], transaction: ITransaction): Promise<number> {
    const rows = await this.select(
      `UPDATE shipping.sop_checklist_item SET removed_at = now(), updated_at = now()
        WHERE id IN (:itemIds) AND removed_at IS NULL RETURNING id`,
      { itemIds: itemIds.length ? [...itemIds] : [0] },
      transaction,
    );
    return rows.length;
  }

  private select(sql: string, replacements: Record<string, unknown>, transaction: ITransaction) {
    return this.sequelize.query<{ readonly id: number }>(sql, {
      replacements,
      type: QueryTypes.SELECT,
      transaction: toSequelizeTransaction(transaction),
    });
  }
}
