import { Injectable } from '@nestjs/common';
import { Op, QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type {
  ICustomerMemoryRepository,
  ICustomerTurn,
} from '../../../application/memory/ports/customer-memory.repository.interface.js';
import type { ICustomerFact, INewCustomerFact } from '../../../domain/memory/customer-fact.js';
import { CustomerFactModel } from './customer-fact.model.js';
import { CustomerTurnModel } from '../assistant/customer-turn.model.js';

@Injectable()
export class SequelizeCustomerMemoryRepository implements ICustomerMemoryRepository {
  constructor(private readonly sequelize: Sequelize) {}

  async listFacts(userId: number): Promise<ICustomerFact[]> {
    const rows = await CustomerFactModel.findAll({
      where: { userId },
      order: [
        ['learnedAt', 'DESC'],
        ['id', 'DESC'],
      ],
    });
    return rows.map(({ id, kind, text, quote, learnedAt }) => ({ id: id as number, kind, text, quote, learnedAt }));
  }

  async addFacts(userId: number, facts: readonly INewCustomerFact[], transaction: ITransaction): Promise<void> {
    await CustomerFactModel.bulkCreate(
      facts.map((fact) => ({ ...fact, userId })),
      { ignoreDuplicates: true, transaction: toSequelizeTransaction(transaction) },
    );
  }

  async removeFact(userId: number, id: number): Promise<boolean> {
    return (await CustomerFactModel.destroy({ where: { id, userId } })) > 0;
  }

  async removeFacts(factIds: readonly number[], transaction: ITransaction): Promise<void> {
    await CustomerFactModel.destroy({
      where: { id: { [Op.in]: [...factIds] } },
      transaction: toSequelizeTransaction(transaction),
    });
  }

  async removeAll(userId: number, transaction: ITransaction): Promise<void> {
    const own = { where: { userId }, transaction: toSequelizeTransaction(transaction) };
    // The turns first: this waits for a worker that learns from them, and then finds the facts it wrote.
    await CustomerTurnModel.destroy(own);
    await CustomerFactModel.destroy(own);
  }

  async removeFactsBefore(learnedBefore: Date): Promise<void> {
    await CustomerFactModel.destroy({ where: { learnedAt: { [Op.lt]: learnedBefore } } });
  }

  async addTurn(turn: Omit<ICustomerTurn, 'id'>): Promise<void> {
    await CustomerTurnModel.create({ ...turn });
  }

  listTurns({ customers, turnsEach }: { customers: number; turnsEach: number }): Promise<ICustomerTurn[]> {
    return this.sequelize.query<ICustomerTurn>(
      `SELECT turn.id, turn.user_id AS "userId", turn.said, turn.answered
         FROM (SELECT user_id, min(id) AS first_id FROM agent_gateway.customer_turn
                GROUP BY user_id ORDER BY first_id LIMIT :customers) waiting
         CROSS JOIN LATERAL (SELECT * FROM agent_gateway.customer_turn
                              WHERE user_id = waiting.user_id ORDER BY id LIMIT :turnsEach) turn
        ORDER BY waiting.first_id, turn.id`,
      { replacements: { customers, turnsEach }, type: QueryTypes.SELECT },
    );
  }

  removeTurns(turnIds: readonly number[], transaction: ITransaction): Promise<number> {
    return CustomerTurnModel.destroy({
      where: { id: { [Op.in]: [...turnIds] } },
      transaction: toSequelizeTransaction(transaction),
    });
  }

  async removeTurnsBefore(createdBefore: Date): Promise<void> {
    await CustomerTurnModel.destroy({ where: { createdAt: { [Op.lt]: createdBefore } } });
  }
}
