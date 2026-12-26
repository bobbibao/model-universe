import { Injectable } from '@nestjs/common';
import { literal, Op } from 'sequelize';
import type { IPage } from '#common/application/page.interface.js';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type {
  AgentTaskStatus,
  IAgentTaskRepository,
  IAgentTaskSearch,
  IAgentTaskView,
  INewAgentTask,
} from '../../../application/tasks/ports/agent-task.repository.interface.js';
import { AgentTaskModel } from './agent-task.model.js';

@Injectable()
export class SequelizeAgentTaskRepository implements IAgentTaskRepository {
  async add(task: INewAgentTask, transaction: ITransaction): Promise<number> {
    const row = await AgentTaskModel.create({ ...task }, { transaction: toSequelizeTransaction(transaction) });
    return row.id as number;
  }

  async search({ status, page, perPage }: IAgentTaskSearch): Promise<IPage<IAgentTaskView>> {
    const { rows, count } = await AgentTaskModel.findAndCountAll({
      where: status ? { status } : {},
      order: [
        [literal(`status = 'OPEN'`), 'DESC'],
        ['createdAt', 'DESC'],
        ['id', 'DESC'],
      ],
      limit: perPage,
      offset: (page - 1) * perPage,
    });
    const items = rows.map(({ id, title, assigneeRole, description, dueAt, status: now, createdAt }) => {
      return { id: id as number, title, assigneeRole, description, dueAt, status: now, createdAt: createdAt as Date };
    });
    return { items, page, perPage, total: count };
  }

  async setStatus(id: number, status: 'OPEN' | 'DONE'): Promise<AgentTaskStatus | null> {
    await AgentTaskModel.update({ status }, { where: { id, status: { [Op.ne]: 'CANCELLED' } } });
    return (await AgentTaskModel.findByPk(id))?.status ?? null;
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
