import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { SequelizeModule } from '@nestjs/sequelize';
import { ACTOR_RESOLVER } from '#platform/auth/actor-resolver.interface.js';
import { RemoveExpiredSessionsHandler } from './application/commands/remove-expired-sessions/remove-expired-sessions.handler.js';
import { SignInHandler } from './application/commands/sign-in/sign-in.handler.js';
import { SignOutHandler } from './application/commands/sign-out/sign-out.handler.js';
import { ACCOUNT_REPOSITORY } from './application/ports/account.repository.interface.js';
import { PASSWORD_HASHER } from './application/ports/password-hasher.interface.js';
import { SESSION_REPOSITORY } from './application/ports/session.repository.interface.js';
import { SIGN_IN_LIMITER } from './application/ports/sign-in-limiter.interface.js';
import { GetSessionAccountHandler } from './application/queries/get-session-account/get-session-account.handler.js';
import { IdentityFacade } from './identity.facade.js';
import { BcryptPasswordHasher } from './infrastructure/bcrypt/bcrypt-password.hasher.js';
import { SequelizeAccountRepository } from './infrastructure/persistence/sequelize-account.repository.js';
import { SequelizeSessionRepository } from './infrastructure/persistence/sequelize-session.repository.js';
import { SessionModel } from './infrastructure/persistence/session.model.js';
import { UserModel } from './infrastructure/persistence/user.model.js';
import { RedisSignInLimiter } from './infrastructure/redis/redis-sign-in.limiter.js';
import { SessionController } from './presentation/customer/session.controller.js';
import { SessionActorResolver } from './presentation/session.actor-resolver.js';
import { SessionCookies } from './presentation/session.cookies.js';

@Module({
  imports: [CqrsModule, SequelizeModule.forFeature([UserModel, SessionModel])],
  controllers: [SessionController],
  providers: [
    { provide: ACCOUNT_REPOSITORY, useClass: SequelizeAccountRepository },
    { provide: SESSION_REPOSITORY, useClass: SequelizeSessionRepository },
    { provide: PASSWORD_HASHER, useClass: BcryptPasswordHasher },
    { provide: SIGN_IN_LIMITER, useClass: RedisSignInLimiter },
    { provide: ACTOR_RESOLVER, useClass: SessionActorResolver },
    SessionCookies,
    SignInHandler,
    SignOutHandler,
    RemoveExpiredSessionsHandler,
    GetSessionAccountHandler,
    IdentityFacade,
  ],
  exports: [ACTOR_RESOLVER, IdentityFacade],
})
export class IdentityModule {}
