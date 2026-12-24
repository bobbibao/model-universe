import { Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { IAgentTaskRepository, INewAgentTask } from '../../application/ports/agent-task.repository.interface.js';
import { AgentTaskModel } from './agent-task.model.js';

@Injectable()
export class SequelizeAgentTaskRepository implements IAgentTaskRepository {
  async add(task: INewAgentTask, transaction: ITransaction): Promise<number> {
    const row = await AgentTaskModel.create({ ...task }, { transaction: toSequelizeTransaction(transaction) });
    return row.id as number;
  }

  async cancel(id: number, transaction: ITransaction) {
    const inTransaction = toSequelizeTransaction(transaction);
    const row = await AgentTaskModel.findByPk(id, { transaction: inTransaction, lock: inTransaction.LOCK.UPDATE });
    if (!row) return null;
    const isCancelled = row.status === 'OPEN';
    if (isCancelled) await row.update({ status: 'CANCELLED' }, { transaction: inTransaction });
    return { isCancelled, status: row.status };
  }
}
