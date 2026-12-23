import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { SequelizeModule } from '@nestjs/sequelize';
import { ACTOR_RESOLVER } from '#platform/auth/actor-resolver.interface.js';
import { BeginSecondFactorSetupHandler } from './application/commands/begin-second-factor-setup/begin-second-factor-setup.handler.js';
import { ChangePasswordHandler } from './application/commands/change-password/change-password.handler.js';
import { ConfirmSecondFactorSetupHandler } from './application/commands/confirm-second-factor-setup/confirm-second-factor-setup.handler.js';
import { CreateFirstAdminHandler } from './application/commands/create-first-admin/create-first-admin.handler.js';
import { RegisterAccountHandler } from './application/commands/register-account/register-account.handler.js';
import { RemoveExpiredSessionsHandler } from './application/commands/remove-expired-sessions/remove-expired-sessions.handler.js';
import { RequestPasswordResetHandler } from './application/commands/request-password-reset/request-password-reset.handler.js';
import { RequestSignUpCodeHandler } from './application/commands/request-sign-up-code/request-sign-up-code.handler.js';
import { ResetPasswordHandler } from './application/commands/reset-password/reset-password.handler.js';
import { ResetSecondFactorHandler } from './application/commands/reset-second-factor/reset-second-factor.handler.js';
import { SignInAdminHandler } from './application/commands/sign-in-admin/sign-in-admin.handler.js';
import { SignInHandler } from './application/commands/sign-in/sign-in.handler.js';
import { SignOutHandler } from './application/commands/sign-out/sign-out.handler.js';
import { StepUpHandler } from './application/commands/step-up/step-up.handler.js';
import { VerifySignUpCodeHandler } from './application/commands/verify-sign-up-code/verify-sign-up-code.handler.js';
import { ACCOUNT_MAILER } from './application/ports/account-mailer.interface.js';
import { ACCOUNT_REPOSITORY } from './application/ports/account.repository.interface.js';
import { AUTHENTICATOR } from './application/ports/authenticator.interface.js';
import { EMAIL_VERIFICATION_REPOSITORY } from './application/ports/email-verification.repository.interface.js';
import { PASSWORD_HASHER } from './application/ports/password-hasher.interface.js';
import { SECOND_FACTOR_LIMITER } from './application/ports/second-factor-limiter.interface.js';
import { SECOND_FACTOR_REPOSITORY } from './application/ports/second-factor.repository.interface.js';
import { SESSION_REPOSITORY } from './application/ports/session.repository.interface.js';
import { SIGN_IN_LIMITER } from './application/ports/sign-in-limiter.interface.js';
import { GetActiveSessionHandler } from './application/queries/get-active-session/get-active-session.handler.js';
import { PasswordGate } from './application/services/password.gate.js';
import { SecondFactorVerifier } from './application/services/second-factor.verifier.js';
import { SessionOpener } from './application/services/session.opener.js';
import { IdentityFacade } from './identity.facade.js';
import { BcryptPasswordHasher } from './infrastructure/bcrypt/bcrypt-password.hasher.js';
import { SecretCipher } from './infrastructure/crypto/secret.cipher.js';
import { TotpAuthenticator } from './infrastructure/otplib/totp.authenticator.js';
import { EmailVerificationModel } from './infrastructure/persistence/email-verification.model.js';
import { SecondFactorModel } from './infrastructure/persistence/second-factor.model.js';
import { SequelizeAccountRepository } from './infrastructure/persistence/sequelize-account.repository.js';
import { SequelizeEmailVerificationRepository } from './infrastructure/persistence/sequelize-email-verification.repository.js';
import { SequelizeSecondFactorRepository } from './infrastructure/persistence/sequelize-second-factor.repository.js';
import { SequelizeSessionRepository } from './infrastructure/persistence/sequelize-session.repository.js';
import { SessionModel } from './infrastructure/persistence/session.model.js';
import { UserModel } from './infrastructure/persistence/user.model.js';
import { RedisSecondFactorLimiter } from './infrastructure/redis/redis-second-factor.limiter.js';
import { RedisSignInLimiter } from './infrastructure/redis/redis-sign-in.limiter.js';
import { SmtpAccountMailer } from './infrastructure/smtp/smtp-account.mailer.js';
import { AdminSecondFactorController } from './presentation/admin/admin-second-factor.controller.js';
import { AdminSessionController } from './presentation/admin/admin-session.controller.js';
import { PasswordController } from './presentation/customer/password.controller.js';
import { RegistrationController } from './presentation/customer/registration.controller.js';
import { SessionController } from './presentation/customer/session.controller.js';
import { FirstAdminBootstrap } from './presentation/first-admin.bootstrap.js';
import { SessionActorResolver } from './presentation/session.actor-resolver.js';
import { SessionCookies } from './presentation/session.cookies.js';

@Module({
  imports: [
    CqrsModule,
    SequelizeModule.forFeature([UserModel, SessionModel, EmailVerificationModel, SecondFactorModel]),
  ],
  controllers: [
    SessionController,
    RegistrationController,
    PasswordController,
    AdminSessionController,
    AdminSecondFactorController,
  ],
  providers: [
    { provide: ACCOUNT_REPOSITORY, useClass: SequelizeAccountRepository },
    { provide: SESSION_REPOSITORY, useClass: SequelizeSessionRepository },
    { provide: EMAIL_VERIFICATION_REPOSITORY, useClass: SequelizeEmailVerificationRepository },
    { provide: ACCOUNT_MAILER, useClass: SmtpAccountMailer },
    { provide: PASSWORD_HASHER, useClass: BcryptPasswordHasher },
    { provide: SIGN_IN_LIMITER, useClass: RedisSignInLimiter },
    { provide: SECOND_FACTOR_REPOSITORY, useClass: SequelizeSecondFactorRepository },
    { provide: SECOND_FACTOR_LIMITER, useClass: RedisSecondFactorLimiter },
    { provide: AUTHENTICATOR, useClass: TotpAuthenticator },
    { provide: ACTOR_RESOLVER, useClass: SessionActorResolver },
    SessionCookies,
    SessionOpener,
    PasswordGate,
    SecondFactorVerifier,
    SecretCipher,
    FirstAdminBootstrap,
    SignInHandler,
    SignOutHandler,
    SignInAdminHandler,
    BeginSecondFactorSetupHandler,
    ConfirmSecondFactorSetupHandler,
    StepUpHandler,
    ResetSecondFactorHandler,
    CreateFirstAdminHandler,
    RequestSignUpCodeHandler,
    VerifySignUpCodeHandler,
    RegisterAccountHandler,
    RequestPasswordResetHandler,
    ResetPasswordHandler,
    ChangePasswordHandler,
    RemoveExpiredSessionsHandler,
    GetActiveSessionHandler,
    IdentityFacade,
  ],
  exports: [ACTOR_RESOLVER, IdentityFacade],
})
export class IdentityModule {}
