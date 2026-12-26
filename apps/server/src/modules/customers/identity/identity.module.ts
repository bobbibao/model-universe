import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CqrsModule } from '@nestjs/cqrs';
import { SequelizeModule } from '@nestjs/sequelize';
import { ACTOR_RESOLVER } from '#platform/auth/actor-resolver.interface.js';
import type { Env } from '#platform/config/env.schema.js';
import { PoliciesModule } from '../../operations/policies/index.js';
import { AssignScopesHandler } from './application/accounts/commands/assign-scopes/assign-scopes.handler.js';
import { BeginSecondFactorSetupHandler } from './application/second-factor/commands/begin-second-factor-setup/begin-second-factor-setup.handler.js';
import { ChangeAccountRoleHandler } from './application/accounts/commands/change-account-role/change-account-role.handler.js';
import { ChangeAccountStatusHandler } from './application/accounts/commands/change-account-status/change-account-status.handler.js';
import { ChangePasswordHandler } from './application/passwords/commands/change-password/change-password.handler.js';
import { ConfirmSecondFactorSetupHandler } from './application/second-factor/commands/confirm-second-factor-setup/confirm-second-factor-setup.handler.js';
import { CreateFirstAdminHandler } from './application/accounts/commands/create-first-admin/create-first-admin.handler.js';
import { FinishGoogleSignInHandler } from './application/google-sign-in/commands/finish-google-sign-in/finish-google-sign-in.handler.js';
import { RegisterAccountHandler } from './application/registration/commands/register-account/register-account.handler.js';
import { RemoveExpiredSessionsHandler } from './application/sessions/commands/remove-expired-sessions/remove-expired-sessions.handler.js';
import { RequestPasswordResetHandler } from './application/passwords/commands/request-password-reset/request-password-reset.handler.js';
import { RequestSignUpCodeHandler } from './application/registration/commands/request-sign-up-code/request-sign-up-code.handler.js';
import { ResetPasswordHandler } from './application/passwords/commands/reset-password/reset-password.handler.js';
import { ResetSecondFactorHandler } from './application/second-factor/commands/reset-second-factor/reset-second-factor.handler.js';
import { SaveCheckoutContactHandler } from './application/accounts/commands/save-checkout-contact/save-checkout-contact.handler.js';
import { SignInAdminHandler } from './application/sessions/commands/sign-in-admin/sign-in-admin.handler.js';
import { SignInHandler } from './application/sessions/commands/sign-in/sign-in.handler.js';
import { SignOutHandler } from './application/sessions/commands/sign-out/sign-out.handler.js';
import { StartGoogleSignInHandler } from './application/google-sign-in/commands/start-google-sign-in/start-google-sign-in.handler.js';
import { StepUpHandler } from './application/second-factor/commands/step-up/step-up.handler.js';
import { UpdateProfileHandler } from './application/accounts/commands/update-profile/update-profile.handler.js';
import { VerifySignUpCodeHandler } from './application/registration/commands/verify-sign-up-code/verify-sign-up-code.handler.js';
import { ACCOUNT_DIRECTORY } from './application/accounts/ports/account-directory.interface.js';
import { MailModule } from '#platform/mail/mail.module.js';
import { ACCOUNT_MAILER } from './application/accounts/ports/account-mailer.interface.js';
import { ACCOUNT_REPOSITORY } from './application/accounts/ports/account.repository.interface.js';
import { AUTHENTICATOR } from './application/second-factor/ports/authenticator.interface.js';
import { EMAIL_VERIFICATION_REPOSITORY } from './application/registration/ports/email-verification.repository.interface.js';
import { GOOGLE_IDENTITY_PROVIDER } from './application/google-sign-in/ports/google-identity-provider.interface.js';
import { PASSWORD_HASHER } from './application/passwords/ports/password-hasher.interface.js';
import { SECOND_FACTOR_LIMITER } from './application/second-factor/ports/second-factor-limiter.interface.js';
import { SECOND_FACTOR_REPOSITORY } from './application/second-factor/ports/second-factor.repository.interface.js';
import { SESSION_REPOSITORY } from './application/sessions/ports/session.repository.interface.js';
import { SIGN_IN_LIMITER } from './application/sessions/ports/sign-in-limiter.interface.js';
import { GetAccountStatsHandler } from './application/accounts/queries/get-account-stats/get-account-stats.handler.js';
import { GetActiveSessionHandler } from './application/sessions/queries/get-active-session/get-active-session.handler.js';
import { GetSignInProvidersHandler } from './application/google-sign-in/queries/get-sign-in-providers/get-sign-in-providers.handler.js';
import { ListAccountsHandler } from './application/accounts/queries/list-accounts/list-accounts.handler.js';
import { ListAdminsHandler } from './application/accounts/queries/list-admins/list-admins.handler.js';
import { ContactLearner } from './application/accounts/services/contact.learner.js';
import { PasswordGate } from './application/passwords/services/password.gate.js';
import { PurchaseRegistry } from './application/accounts/services/purchase.registry.js';
import { SecondFactorVerifier } from './application/second-factor/services/second-factor.verifier.js';
import { SessionOpener } from './application/sessions/services/session.opener.js';
import { IdentityFacade } from './identity.facade.js';
import { BcryptPasswordHasher } from './infrastructure/bcrypt/bcrypt-password.hasher.js';
import { SecretCipher } from './infrastructure/crypto/secret.cipher.js';
import { GoogleIdentityProvider } from './infrastructure/google/google-identity.provider.js';
import { GOOGLE_OPTIONS, type IGoogleOptions } from './infrastructure/google/google-options.interface.js';
import { TotpAuthenticator } from './infrastructure/otplib/totp.authenticator.js';
import { EmailVerificationModel } from './infrastructure/persistence/registration/email-verification.model.js';
import { SecondFactorModel } from './infrastructure/persistence/second-factor/second-factor.model.js';
import { SequelizeAccountDirectory } from './infrastructure/persistence/accounts/sequelize-account.directory.js';
import { SequelizeAccountRepository } from './infrastructure/persistence/accounts/sequelize-account.repository.js';
import { SequelizeEmailVerificationRepository } from './infrastructure/persistence/registration/sequelize-email-verification.repository.js';
import { SequelizeSecondFactorRepository } from './infrastructure/persistence/second-factor/sequelize-second-factor.repository.js';
import { SequelizeSessionRepository } from './infrastructure/persistence/sessions/sequelize-session.repository.js';
import { SessionModel } from './infrastructure/persistence/sessions/session.model.js';
import { UserModel } from './infrastructure/persistence/accounts/user.model.js';
import { RedisSecondFactorLimiter } from './infrastructure/redis/redis-second-factor.limiter.js';
import { RedisSignInLimiter } from './infrastructure/redis/redis-sign-in.limiter.js';
import { SmtpAccountMailer } from './infrastructure/smtp/smtp-account.mailer.js';
import { AdminAccountController } from './presentation/admin/admin-account.controller.js';
import { AdminScopeController } from './presentation/admin/admin-scope.controller.js';
import { AdminSecondFactorController } from './presentation/admin/admin-second-factor.controller.js';
import { AdminSessionController } from './presentation/admin/admin-session.controller.js';
import { GoogleSignInController } from './presentation/customer/google-sign-in.controller.js';
import { PasswordController } from './presentation/customer/password.controller.js';
import { ProfileController } from './presentation/customer/profile.controller.js';
import { RegistrationController } from './presentation/customer/registration.controller.js';
import { SessionController } from './presentation/customer/session.controller.js';
import { FirstAdminBootstrap } from './presentation/first-admin.bootstrap.js';
import { GoogleFlowCookie } from './presentation/google-flow.cookie.js';
import { SessionActorResolver } from './presentation/session.actor-resolver.js';
import { SessionCookies } from './presentation/session.cookies.js';

@Module({
  imports: [
    MailModule,
    CqrsModule,
    PoliciesModule,
    SequelizeModule.forFeature([UserModel, SessionModel, EmailVerificationModel, SecondFactorModel]),
  ],
  controllers: [
    SessionController,
    RegistrationController,
    PasswordController,
    GoogleSignInController,
    AdminSessionController,
    AdminSecondFactorController,
    ProfileController,
    AdminAccountController,
    AdminScopeController,
  ],
  providers: [
    { provide: ACCOUNT_REPOSITORY, useClass: SequelizeAccountRepository },
    { provide: ACCOUNT_DIRECTORY, useClass: SequelizeAccountDirectory },
    { provide: SESSION_REPOSITORY, useClass: SequelizeSessionRepository },
    { provide: EMAIL_VERIFICATION_REPOSITORY, useClass: SequelizeEmailVerificationRepository },
    { provide: ACCOUNT_MAILER, useClass: SmtpAccountMailer },
    { provide: PASSWORD_HASHER, useClass: BcryptPasswordHasher },
    { provide: SIGN_IN_LIMITER, useClass: RedisSignInLimiter },
    { provide: SECOND_FACTOR_REPOSITORY, useClass: SequelizeSecondFactorRepository },
    { provide: SECOND_FACTOR_LIMITER, useClass: RedisSecondFactorLimiter },
    { provide: AUTHENTICATOR, useClass: TotpAuthenticator },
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
    PasswordGate,
    SecondFactorVerifier,
    SecretCipher,
    FirstAdminBootstrap,
    ContactLearner,
    PurchaseRegistry,
    SignInHandler,
    SignOutHandler,
    SignInAdminHandler,
    BeginSecondFactorSetupHandler,
    ConfirmSecondFactorSetupHandler,
    StepUpHandler,
    ResetSecondFactorHandler,
    CreateFirstAdminHandler,
    StartGoogleSignInHandler,
    FinishGoogleSignInHandler,
    RequestSignUpCodeHandler,
    VerifySignUpCodeHandler,
    RegisterAccountHandler,
    RequestPasswordResetHandler,
    ResetPasswordHandler,
    ChangePasswordHandler,
    UpdateProfileHandler,
    SaveCheckoutContactHandler,
    ChangeAccountRoleHandler,
    ChangeAccountStatusHandler,
    AssignScopesHandler,
    RemoveExpiredSessionsHandler,
    GetActiveSessionHandler,
    GetSignInProvidersHandler,
    ListAccountsHandler,
    GetAccountStatsHandler,
    ListAdminsHandler,
    IdentityFacade,
  ],
  exports: [ACTOR_RESOLVER, IdentityFacade],
})
export class IdentityModule {}
