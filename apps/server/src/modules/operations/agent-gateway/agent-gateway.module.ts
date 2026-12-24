import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CqrsModule } from '@nestjs/cqrs';
import { SequelizeModule } from '@nestjs/sequelize';
import type { Env } from '#platform/config/env.schema.js';
import { PricingModule } from '../../catalog/pricing/index.js';
import { ProductsModule } from '../../catalog/products/index.js';
import { LoyaltyModule } from '../../customers/loyalty/index.js';
import { MarketModule } from '../../growth/market/index.js';
import { MarketingModule } from '../../growth/marketing/index.js';
import { ApplyAgentRequestHandler } from './application/commands/apply-agent-request/apply-agent-request.handler.js';
import { RevertAgentActionHandler } from './application/commands/revert-agent-action/revert-agent-action.handler.js';
import { ADMIN_NOTICES } from './application/ports/admin-notices.interface.js';
import { AGENT_ACTION_REPOSITORY } from './application/ports/agent-action.repository.interface.js';
import { AGENT_SETTINGS_REPOSITORY } from './application/ports/agent-settings.repository.interface.js';
import { AGENT_TASK_REPOSITORY } from './application/ports/agent-task.repository.interface.js';
import { GRANT_VERIFIER } from './application/ports/grant.verifier.interface.js';
import { SHOP_STATE_READER } from './application/ports/shop-state.reader.interface.js';
import { SOP_CHECKLIST } from './application/ports/sop-checklist.interface.js';
import { ListAgentActionsHandler } from './application/queries/list-agent-actions/list-agent-actions.handler.js';
import { ActionRecorder } from './application/services/action.recorder.js';
import { ActionUndoer } from './application/services/action.undoer.js';
import { MarketingWriter } from './application/services/marketing.writer.js';
import { PromotionWriter } from './application/services/promotion.writer.js';
import { ReportWriter } from './application/services/report.writer.js';
import { ShopWriter } from './application/services/shop.writer.js';
import { JoseGrantVerifier } from './infrastructure/jose-grant.verifier.js';
import { AgentActionModel } from './infrastructure/persistence/agent-action.model.js';
import { AgentTaskModel } from './infrastructure/persistence/agent-task.model.js';
import { SequelizeAdminNotices } from './infrastructure/persistence/sequelize-admin.notices.js';
import { SequelizeAgentActionRepository } from './infrastructure/persistence/sequelize-agent-action.repository.js';
import { SequelizeAgentSettingsRepository } from './infrastructure/persistence/sequelize-agent-settings.repository.js';
import { SequelizeAgentTaskRepository } from './infrastructure/persistence/sequelize-agent-task.repository.js';
import { SequelizeShopStateReader } from './infrastructure/persistence/sequelize-shop-state.reader.js';
import { SequelizeSopChecklist } from './infrastructure/persistence/sequelize-sop.checklist.js';
import { AdminAgentActionsController } from './presentation/admin/admin-agent-actions.controller.js';
import { AgentApiController } from './presentation/agent/agent-api.controller.js';

/** The only way the shop agent changes the shop: checked, recorded, applied once and taken back when it asks. */
@Module({
  imports: [
    CqrsModule,
    LoyaltyModule,
    MarketModule,
    MarketingModule,
    PricingModule,
    ProductsModule,
    SequelizeModule.forFeature([AgentActionModel, AgentTaskModel]),
  ],
  controllers: [AgentApiController, AdminAgentActionsController],
  providers: [
    {
      provide: GRANT_VERIFIER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) =>
        new JoseGrantVerifier(config.get('AGENT_APPROVAL_SECRET', { infer: true })),
    },
    { provide: ADMIN_NOTICES, useClass: SequelizeAdminNotices },
    { provide: AGENT_ACTION_REPOSITORY, useClass: SequelizeAgentActionRepository },
    { provide: AGENT_SETTINGS_REPOSITORY, useClass: SequelizeAgentSettingsRepository },
    { provide: AGENT_TASK_REPOSITORY, useClass: SequelizeAgentTaskRepository },
    { provide: SHOP_STATE_READER, useClass: SequelizeShopStateReader },
    { provide: SOP_CHECKLIST, useClass: SequelizeSopChecklist },
    ActionRecorder,
    ActionUndoer,
    MarketingWriter,
    PromotionWriter,
    ReportWriter,
    ShopWriter,
    ApplyAgentRequestHandler,
    RevertAgentActionHandler,
    ListAgentActionsHandler,
  ],
})
export class AgentGatewayModule {}
