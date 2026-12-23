import { Injectable } from '@nestjs/common';
import { Op } from 'sequelize';
import type { INewSession, ISessionRepository } from '../../application/ports/session.repository.interface.js';
import type { Account } from '../../domain/account.entity.js';
import type { SessionAudience } from '../../domain/session.policy.js';
import { SessionModel } from './session.model.js';
import { toAccount } from './to-account.js';
import { UserModel } from './user.model.js';

@Injectable()
export class SequelizeSessionRepository implements ISessionRepository {
  async add(session: INewSession): Promise<void> {
    await SessionModel.create({ ...session });
  }

  async findAccount(tokenHash: string, audience: SessionAudience): Promise<Account | null> {
    const session = await SessionModel.findOne({
      where: { tokenHash, audience, expiresAt: { [Op.gt]: new Date() } },
      include: [{ model: UserModel, required: true, where: { isActive: true } }],
    });
    return session && session.sessionVersion === session.user.sessionVersion ? toAccount(session.user) : null;
  }

  async remove(tokenHash: string): Promise<void> {
    await SessionModel.destroy({ where: { tokenHash } });
  }

  async removeExpired(): Promise<void> {
    await SessionModel.destroy({ where: { expiresAt: { [Op.lte]: new Date() } } });
  }
}
