import { Module } from '@nestjs/common';
import { FEATURE_MODULES } from './feature-modules.js';
import { IdentityModule } from './modules/customers/identity/index.js';
import { AuthModule } from '#platform/auth/auth.module.js';
import { HealthModule } from '#platform/health/health.module.js';
import { HttpModule } from '#platform/http/http.module.js';
import { PlatformModule } from '#platform/platform.module.js';

/** The api process: HTTP. */
@Module({
  imports: [
    PlatformModule.register({ hasRelay: false }),
    HttpModule,
    AuthModule.register(IdentityModule),
    HealthModule,
    ...FEATURE_MODULES,
  ],
})
export class AppModule {}
