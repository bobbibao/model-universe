import { Injectable } from '@nestjs/common';
import { Op } from 'sequelize';
import type {
  IHighRiskApproval,
  IHighRiskApprovalRepository,
} from '../../../application/approvals/ports/high-risk-approval.repository.interface.js';
import { AgentApprovalModel } from './agent-approval.model.js';

@Injectable()
export class SequelizeHighRiskApprovalRepository implements IHighRiskApprovalRepository {
  async isApprovedByAnother(approval: IHighRiskApproval, userId: number): Promise<boolean> {
    return (await AgentApprovalModel.count({ where: { ...approval, approverUserId: { [Op.ne]: userId } } })) > 0;
  }

  async add(approval: IHighRiskApproval, approverUserId: number): Promise<void> {
    await AgentApprovalModel.create({ ...approval, approverUserId });
  }
}
