import { Injectable } from '@nestjs/common';
import { Op } from 'sequelize';
import type { IPage, IPageRequest } from '#common/application/page.interface.js';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { IProposalOrigin, IProposalRepository } from '../../application/ports/proposal.repository.interface.js';
import { type INewProposal, Proposal, type ProposalState } from '../../domain/proposal.entity.js';
import { ProductChangeModel } from './product-change.model.js';
import { ProposalModel } from './proposal.model.js';

const toProposal = (row: ProposalModel): Proposal => {
  const { changeId, productId, kind, before, after, stockReason, why, state } = row;
  return Proposal.restore({
    ...{ id: row.id as number, changeId, productId, why, state },
    change: { kind, before, after, ...(stockReason !== null && { stockReason }) } as INewProposal['change'],
    ...{ decidedByUserId: row.decidedByUserId, decidedAt: row.decidedAt, createdAt: row.createdAt },
  });
};

@Injectable()
export class ProposalRepository implements IProposalRepository {
  async add({ changeId, productId, why, change }: INewProposal, transaction: ITransaction): Promise<number | null> {
    const stockReason = change.kind === 'stock' ? change.stockReason : null;
    const { kind, before, after } = change;
    const [row] = await ProposalModel.bulkCreate(
      [{ changeId, productId, why, kind, before, after, stockReason, state: 'open', createdAt: new Date() }],
      { ignoreDuplicates: true, transaction: toSequelizeTransaction(transaction) },
    );
    // PostgreSQL gives a skipped row no id.
    return (row?.id as number | null | undefined) ?? null;
  }

  async lock(
    by: { readonly id: number } | { readonly changeId: number },
    inTransaction: ITransaction,
  ): Promise<Proposal | null> {
    const transaction = toSequelizeTransaction(inTransaction);
    const row = await ProposalModel.findOne({ where: { ...by }, transaction, lock: transaction.LOCK.UPDATE });
    return row && toProposal(row);
  }

  async save({ props }: Proposal, transaction: ITransaction): Promise<void> {
    const { id, state, decidedByUserId, decidedAt } = props;
    await ProposalModel.update(
      { state, decidedByUserId, decidedAt },
      { where: { id }, transaction: toSequelizeTransaction(transaction) },
    );
  }

  async list(
    states: readonly ProposalState[],
    page: IPageRequest,
  ): Promise<IPage<{ readonly proposal: Proposal; readonly origin: IProposalOrigin }>> {
    const { rows, count } = await ProposalModel.findAndCountAll({
      ...(states.length > 0 && { where: { state: { [Op.in]: [...states] } } }),
      include: [{ model: ProductChangeModel, attributes: ['application', 'userId'], required: true }],
      order: [['id', 'DESC']],
      limit: page.perPage,
      offset: (page.page - 1) * page.perPage,
    });
    return {
      ...page,
      total: count,
      items: rows.map((row) => ({
        proposal: toProposal(row),
        origin: { application: row.origin.application, userId: row.origin.userId },
      })),
    };
  }
}
