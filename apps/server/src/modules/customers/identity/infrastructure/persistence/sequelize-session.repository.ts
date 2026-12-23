import { Injectable } from '@nestjs/common';
import { Op } from 'sequelize';
import type {
  IActiveSession,
  INewSession,
  ISessionRepository,
} from '../../application/ports/session.repository.interface.js';
import type { SessionAudience } from '../../domain/session.policy.js';
import { SessionModel } from './session.model.js';
import { toAccount } from './to-account.js';
import { UserModel } from './user.model.js';

@Injectable()
export class SequelizeSessionRepository implements ISessionRepository {
  async add(session: INewSession): Promise<void> {
    await SessionModel.create({ ...session });
  }

  async find(tokenHash: string, audience: SessionAudience): Promise<IActiveSession | null> {
    const session = await SessionModel.findOne({
      where: { tokenHash, audience, expiresAt: { [Op.gt]: new Date() } },
      include: [{ model: UserModel, required: true, where: { isActive: true } }],
    });
    if (session?.sessionVersion !== session?.user.sessionVersion) return null;
    return session && { account: toAccount(session.user), steppedUpAt: session.stepUpAt };
  }

  async stepUp(tokenHash: string, steppedUpAt: Date): Promise<void> {
    await SessionModel.update({ stepUpAt: steppedUpAt }, { where: { tokenHash } });
  }

  async remove(tokenHash: string): Promise<void> {
    await SessionModel.destroy({ where: { tokenHash } });
  }

  async removeExpired(): Promise<void> {
    await SessionModel.destroy({ where: { expiresAt: { [Op.lte]: new Date() } } });
  }
}
