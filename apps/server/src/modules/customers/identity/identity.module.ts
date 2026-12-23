import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CqrsModule } from '@nestjs/cqrs';
import { SequelizeModule } from '@nestjs/sequelize';
import { ACTOR_RESOLVER } from '#platform/auth/actor-resolver.interface.js';
import type { Env } from '#platform/config/env.schema.js';
import { ChangePasswordHandler } from './application/commands/change-password/change-password.handler.js';
import { FinishGoogleSignInHandler } from './application/commands/finish-google-sign-in/finish-google-sign-in.handler.js';
import { RegisterAccountHandler } from './application/commands/register-account/register-account.handler.js';
import { RemoveExpiredSessionsHandler } from './application/commands/remove-expired-sessions/remove-expired-sessions.handler.js';
import { RequestPasswordResetHandler } from './application/commands/request-password-reset/request-password-reset.handler.js';
import { RequestSignUpCodeHandler } from './application/commands/request-sign-up-code/request-sign-up-code.handler.js';
import { ResetPasswordHandler } from './application/commands/reset-password/reset-password.handler.js';
import { SignInHandler } from './application/commands/sign-in/sign-in.handler.js';
import { SignOutHandler } from './application/commands/sign-out/sign-out.handler.js';
import { StartGoogleSignInHandler } from './application/commands/start-google-sign-in/start-google-sign-in.handler.js';
import { VerifySignUpCodeHandler } from './application/commands/verify-sign-up-code/verify-sign-up-code.handler.js';
import { ACCOUNT_MAILER } from './application/ports/account-mailer.interface.js';
import { ACCOUNT_REPOSITORY } from './application/ports/account.repository.interface.js';
import { EMAIL_VERIFICATION_REPOSITORY } from './application/ports/email-verification.repository.interface.js';
import { GOOGLE_IDENTITY_PROVIDER } from './application/ports/google-identity-provider.interface.js';
import { PASSWORD_HASHER } from './application/ports/password-hasher.interface.js';
import { SESSION_REPOSITORY } from './application/ports/session.repository.interface.js';
import { SIGN_IN_LIMITER } from './application/ports/sign-in-limiter.interface.js';
import { GetSessionAccountHandler } from './application/queries/get-session-account/get-session-account.handler.js';
import { GetSignInProvidersHandler } from './application/queries/get-sign-in-providers/get-sign-in-providers.handler.js';
import { SessionOpener } from './application/services/session.opener.js';
import { IdentityFacade } from './identity.facade.js';
import { BcryptPasswordHasher } from './infrastructure/bcrypt/bcrypt-password.hasher.js';
import { GoogleIdentityProvider } from './infrastructure/google/google-identity.provider.js';
import { GOOGLE_OPTIONS, type IGoogleOptions } from './infrastructure/google/google-options.interface.js';
import { EmailVerificationModel } from './infrastructure/persistence/email-verification.model.js';
import { SequelizeAccountRepository } from './infrastructure/persistence/sequelize-account.repository.js';
import { SequelizeEmailVerificationRepository } from './infrastructure/persistence/sequelize-email-verification.repository.js';
import { SequelizeSessionRepository } from './infrastructure/persistence/sequelize-session.repository.js';
import { SessionModel } from './infrastructure/persistence/session.model.js';
import { UserModel } from './infrastructure/persistence/user.model.js';
import { RedisSignInLimiter } from './infrastructure/redis/redis-sign-in.limiter.js';
import { SmtpAccountMailer } from './infrastructure/smtp/smtp-account.mailer.js';
import { GoogleSignInController } from './presentation/customer/google-sign-in.controller.js';
import { PasswordController } from './presentation/customer/password.controller.js';
import { RegistrationController } from './presentation/customer/registration.controller.js';
import { SessionController } from './presentation/customer/session.controller.js';
import { GoogleFlowCookie } from './presentation/google-flow.cookie.js';
import { SessionActorResolver } from './presentation/session.actor-resolver.js';
import { SessionCookies } from './presentation/session.cookies.js';

@Module({
  imports: [CqrsModule, SequelizeModule.forFeature([UserModel, SessionModel, EmailVerificationModel])],
  controllers: [SessionController, RegistrationController, PasswordController, GoogleSignInController],
  providers: [
    { provide: ACCOUNT_REPOSITORY, useClass: SequelizeAccountRepository },
    { provide: SESSION_REPOSITORY, useClass: SequelizeSessionRepository },
    { provide: EMAIL_VERIFICATION_REPOSITORY, useClass: SequelizeEmailVerificationRepository },
    { provide: ACCOUNT_MAILER, useClass: SmtpAccountMailer },
    { provide: PASSWORD_HASHER, useClass: BcryptPasswordHasher },
    { provide: SIGN_IN_LIMITER, useClass: RedisSignInLimiter },
    { provide: GOOGLE_IDENTITY_PROVIDER, useClass: GoogleIdentityProvider },
    {
      provide: GOOGLE_OPTIONS,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): IGoogleOptions => {
        const clientId = config.get('GOOGLE_CLIENT_ID', { infer: true });
        const clientSecret = config.get('GOOGLE_CLIENT_SECRET', { infer: true });
        return {
          credentials: clientId && clientSecret ? { clientId, clientSecret } : null,
          callbackUrl: `${config.get('SHOP_PUBLIC_URL', { infer: true })}/api/auth/google/callback`,
        };
      },
    },
    { provide: ACTOR_RESOLVER, useClass: SessionActorResolver },
    SessionCookies,
    GoogleFlowCookie,
    SessionOpener,
    SignInHandler,
    SignOutHandler,
    StartGoogleSignInHandler,
    FinishGoogleSignInHandler,
    RequestSignUpCodeHandler,
    VerifySignUpCodeHandler,
    RegisterAccountHandler,
    RequestPasswordResetHandler,
    ResetPasswordHandler,
    ChangePasswordHandler,
    RemoveExpiredSessionsHandler,
    GetSessionAccountHandler,
    GetSignInProvidersHandler,
    IdentityFacade,
  ],
  exports: [ACTOR_RESOLVER, IdentityFacade],
})
export class IdentityModule {}
