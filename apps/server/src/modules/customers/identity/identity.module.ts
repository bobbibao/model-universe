import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { SequelizeModule } from '@nestjs/sequelize';
import { ACTOR_RESOLVER } from '#platform/auth/actor-resolver.interface.js';
import { ChangePasswordHandler } from './application/commands/change-password/change-password.handler.js';
import { RegisterAccountHandler } from './application/commands/register-account/register-account.handler.js';
import { RemoveExpiredSessionsHandler } from './application/commands/remove-expired-sessions/remove-expired-sessions.handler.js';
import { RequestPasswordResetHandler } from './application/commands/request-password-reset/request-password-reset.handler.js';
import { RequestSignUpCodeHandler } from './application/commands/request-sign-up-code/request-sign-up-code.handler.js';
import { ResetPasswordHandler } from './application/commands/reset-password/reset-password.handler.js';
import { SaveCheckoutContactHandler } from './application/commands/save-checkout-contact/save-checkout-contact.handler.js';
import { SignInHandler } from './application/commands/sign-in/sign-in.handler.js';
import { SignOutHandler } from './application/commands/sign-out/sign-out.handler.js';
import { UpdateProfileHandler } from './application/commands/update-profile/update-profile.handler.js';
import { VerifySignUpCodeHandler } from './application/commands/verify-sign-up-code/verify-sign-up-code.handler.js';
import { ACCOUNT_MAILER } from './application/ports/account-mailer.interface.js';
import { ACCOUNT_REPOSITORY } from './application/ports/account.repository.interface.js';
import { EMAIL_VERIFICATION_REPOSITORY } from './application/ports/email-verification.repository.interface.js';
import { PASSWORD_HASHER } from './application/ports/password-hasher.interface.js';
import { SESSION_REPOSITORY } from './application/ports/session.repository.interface.js';
import { SIGN_IN_LIMITER } from './application/ports/sign-in-limiter.interface.js';
import { GetSessionAccountHandler } from './application/queries/get-session-account/get-session-account.handler.js';
import { ContactLearner } from './application/services/contact.learner.js';
import { SessionOpener } from './application/services/session.opener.js';
import { IdentityFacade } from './identity.facade.js';
import { BcryptPasswordHasher } from './infrastructure/bcrypt/bcrypt-password.hasher.js';
import { EmailVerificationModel } from './infrastructure/persistence/email-verification.model.js';
import { SequelizeAccountRepository } from './infrastructure/persistence/sequelize-account.repository.js';
import { SequelizeEmailVerificationRepository } from './infrastructure/persistence/sequelize-email-verification.repository.js';
import { SequelizeSessionRepository } from './infrastructure/persistence/sequelize-session.repository.js';
import { SessionModel } from './infrastructure/persistence/session.model.js';
import { UserModel } from './infrastructure/persistence/user.model.js';
import { RedisSignInLimiter } from './infrastructure/redis/redis-sign-in.limiter.js';
import { SmtpAccountMailer } from './infrastructure/smtp/smtp-account.mailer.js';
import { PasswordController } from './presentation/customer/password.controller.js';
import { ProfileController } from './presentation/customer/profile.controller.js';
import { RegistrationController } from './presentation/customer/registration.controller.js';
import { SessionController } from './presentation/customer/session.controller.js';
import { SessionActorResolver } from './presentation/session.actor-resolver.js';
import { SessionCookies } from './presentation/session.cookies.js';

@Module({
  imports: [CqrsModule, SequelizeModule.forFeature([UserModel, SessionModel, EmailVerificationModel])],
  controllers: [
    SessionController,
    RegistrationController,
    PasswordController,
    ProfileController,
  ],
  providers: [
    { provide: ACCOUNT_REPOSITORY, useClass: SequelizeAccountRepository },
    { provide: SESSION_REPOSITORY, useClass: SequelizeSessionRepository },
    { provide: EMAIL_VERIFICATION_REPOSITORY, useClass: SequelizeEmailVerificationRepository },
    { provide: ACCOUNT_MAILER, useClass: SmtpAccountMailer },
    { provide: PASSWORD_HASHER, useClass: BcryptPasswordHasher },
    { provide: SIGN_IN_LIMITER, useClass: RedisSignInLimiter },
    { provide: ACTOR_RESOLVER, useClass: SessionActorResolver },
    SessionCookies,
    SessionOpener,
    ContactLearner,
    SignInHandler,
    SignOutHandler,
    RequestSignUpCodeHandler,
    VerifySignUpCodeHandler,
    RegisterAccountHandler,
    RequestPasswordResetHandler,
    ResetPasswordHandler,
    ChangePasswordHandler,
    UpdateProfileHandler,
    SaveCheckoutContactHandler,
    RemoveExpiredSessionsHandler,
    GetSessionAccountHandler,
    IdentityFacade,
  ],
  exports: [ACTOR_RESOLVER, IdentityFacade],
})
export class IdentityModule {}
