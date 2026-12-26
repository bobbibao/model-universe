import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CqrsModule } from '@nestjs/cqrs';
import { SequelizeModule } from '@nestjs/sequelize';
import type { Env } from '#platform/config/env.schema.js';
import { CategoriesModule } from '../../catalog/categories/index.js';
import { InventoryModule } from '../../catalog/inventory/index.js';
import { PricingModule } from '../../catalog/pricing/index.js';
import { ProductsModule } from '../../catalog/products/index.js';
import { EngagementModule } from '../../customers/engagement/index.js';
import { IdentityModule } from '../../customers/identity/index.js';
import { LoyaltyModule } from '../../customers/loyalty/index.js';
import { ProfileModule } from '../../customers/profile/index.js';
import { MarketModule } from '../../growth/market/index.js';
import { storePoliciesOf } from '../../growth/mcp/index.js';
import { MarketingModule } from '../../growth/marketing/index.js';
import { CheckoutModule } from '../../sales/checkout/index.js';
import { OrdersModule } from '../../sales/orders/index.js';
import { ReturnsModule } from '../../sales/returns/index.js';
import { NotificationsModule } from '../notifications/index.js';
import { AgentGatewayFacade } from './agent-gateway.facade.js';
import { ApplyAgentRequestHandler } from './application/actions/commands/apply-agent-request/apply-agent-request.handler.js';
import { ChangeAgentSettingHandler } from './application/settings/commands/change-agent-setting/change-agent-setting.handler.js';
import { ForgetCustomerHandler } from './application/memory/commands/forget-customer/forget-customer.handler.js';
import { ForwardToAgentHandler } from './application/copilot/commands/forward-to-agent/forward-to-agent.handler.js';
import { LearnFromCustomersHandler } from './application/memory/commands/learn-from-customers/learn-from-customers.handler.js';
import { PruneCustomerMemoryHandler } from './application/memory/commands/prune-customer-memory/prune-customer-memory.handler.js';
import { RevertAgentActionHandler } from './application/actions/commands/revert-agent-action/revert-agent-action.handler.js';
import { SetAgentTaskStatusHandler } from './application/tasks/commands/set-agent-task-status/set-agent-task-status.handler.js';
import { AGENT_ACTION_REPOSITORY } from './application/actions/ports/agent-action.repository.interface.js';
import { AGENT_SERVER } from './application/copilot/ports/agent-server.interface.js';
import { AGENT_SETTINGS_REPOSITORY } from './application/settings/ports/agent-settings.repository.interface.js';
import { AGENT_TASK_REPOSITORY } from './application/tasks/ports/agent-task.repository.interface.js';
import { ASSISTANT_SPENDING_REPOSITORY } from './application/assistant/ports/assistant-spending.repository.interface.js';
import { CUSTOMER_MEMORY_REPOSITORY } from './application/memory/ports/customer-memory.repository.interface.js';
import { CUSTOMER_PLANNER } from './application/assistant/ports/customer.planner.interface.js';
import { GRANT_SIGNER } from './application/approvals/ports/grant.signer.interface.js';
import { GRANT_VERIFIER } from './application/approvals/ports/grant.verifier.interface.js';
import { HIGH_RISK_APPROVAL_REPOSITORY } from './application/approvals/ports/high-risk-approval.repository.interface.js';
import { MEMORY_LEARNER } from './application/memory/ports/memory.learner.interface.js';
import { SHOP_STATE_READER } from './application/actions/ports/shop-state.reader.interface.js';
import { AnswerCustomerHandler } from './application/assistant/queries/answer-customer/answer-customer.handler.js';
import { GetCustomerMemoryHandler } from './application/memory/queries/get-customer-memory/get-customer-memory.handler.js';
import { GetAgentSettingsHandler } from './application/settings/queries/get-agent-settings/get-agent-settings.handler.js';
import { ListAgentActionsHandler } from './application/actions/queries/list-agent-actions/list-agent-actions.handler.js';
import { ListAgentTasksHandler } from './application/tasks/queries/list-agent-tasks/list-agent-tasks.handler.js';
import { ActionChecker } from './application/actions/services/action.checker.js';
import { ActionRecorder } from './application/actions/services/action.recorder.js';
import { ActionUndoer } from './application/actions/services/action.undoer.js';
import { AssistantMeter } from './application/assistant/services/assistant.meter.js';
import { CustomerProfileReader } from './application/memory/services/customer-profile.reader.js';
import { CustomerReader, STORE_POLICIES } from './application/assistant/services/customer.reader.js';
import { HighRiskGate } from './application/approvals/services/high-risk.gate.js';
import { MarketingWriter } from './application/actions/services/marketing.writer.js';
import { PromotionWriter } from './application/actions/services/promotion.writer.js';
import { ProposalDecider } from './application/approvals/services/proposal.decider.js';
import { RampGate } from './application/settings/services/ramp.gate.js';
import { ReaderGate } from './application/copilot/services/reader.gate.js';
import { ReportWriter } from './application/actions/services/report.writer.js';
import { RunPreparer } from './application/copilot/services/run.preparer.js';
import { ShopWriter } from './application/actions/services/shop.writer.js';
import { ThreadReader } from './application/copilot/services/thread.reader.js';
import { ToolDecider } from './application/approvals/services/tool.decider.js';
import { AgentCustomerPlanner } from './infrastructure/agent-server/agent-customer.planner.js';
import { AgentMemoryLearner } from './infrastructure/agent-server/agent-memory.learner.js';
import { HttpAgentServer } from './infrastructure/agent-server/http-agent.server.js';
import { JoseGrantSigner } from './infrastructure/jose-grant.signer.js';
import { JoseGrantVerifier } from './infrastructure/jose-grant.verifier.js';
import { AgentActionModel } from './infrastructure/persistence/actions/agent-action.model.js';
import { AgentApprovalModel } from './infrastructure/persistence/approvals/agent-approval.model.js';
import { AgentSettingAuditModel } from './infrastructure/persistence/settings/agent-setting-audit.model.js';
import { AgentSettingModel } from './infrastructure/persistence/settings/agent-setting.model.js';
import { AgentTaskModel } from './infrastructure/persistence/tasks/agent-task.model.js';
import { CustomerFactModel } from './infrastructure/persistence/memory/customer-fact.model.js';
import { CustomerTurnModel } from './infrastructure/persistence/assistant/customer-turn.model.js';
import { SequelizeAgentActionRepository } from './infrastructure/persistence/actions/sequelize-agent-action.repository.js';
import { SequelizeAgentSettingsRepository } from './infrastructure/persistence/settings/sequelize-agent-settings.repository.js';
import { SequelizeAgentTaskRepository } from './infrastructure/persistence/tasks/sequelize-agent-task.repository.js';
import { SequelizeAssistantSpendingRepository } from './infrastructure/persistence/assistant/sequelize-assistant-spending.repository.js';
import { SequelizeCustomerMemoryRepository } from './infrastructure/persistence/memory/sequelize-customer-memory.repository.js';
import { SequelizeHighRiskApprovalRepository } from './infrastructure/persistence/approvals/sequelize-high-risk-approval.repository.js';
import { SequelizeShopStateReader } from './infrastructure/persistence/actions/sequelize-shop-state.reader.js';
import { AdminAgentActionsController } from './presentation/admin/admin-agent-actions.controller.js';
import { AdminAgentServerController } from './presentation/admin/admin-agent-server.controller.js';
import { AdminAgentSettingsController } from './presentation/admin/admin-agent-settings.controller.js';
import { AdminAgentTasksController } from './presentation/admin/admin-agent-tasks.controller.js';
import { SwitchReflexHandler } from './application/reflexes/commands/switch-reflex/switch-reflex.handler.js';
import { TeachAssistantHandler } from './application/reflexes/commands/teach-assistant/teach-assistant.handler.js';
import { TellOutcomesHandler } from './application/reflexes/commands/tell-outcomes/tell-outcomes.handler.js';
import { ASSISTANT_ANSWER_REPOSITORY } from './application/assistant/ports/assistant-answer.repository.interface.js';
import { REFLEX_BOOK } from './application/reflexes/ports/reflex-book.interface.js';
import { GetAssistantOverviewHandler } from './application/assistant/queries/get-assistant-overview/get-assistant-overview.handler.js';
import { ListReflexesHandler } from './application/reflexes/queries/list-reflexes/list-reflexes.handler.js';
import { AnswerJournal } from './application/assistant/services/answer.journal.js';
import { AgentReflexBook } from './infrastructure/agent-server/agent-reflex.book.js';
import { SequelizeAssistantAnswerRepository } from './infrastructure/persistence/assistant/sequelize-assistant-answer.repository.js';
import { AdminAssistantController } from './presentation/admin/admin-assistant.controller.js';
import { AssistantTurns } from './presentation/customer/assistant.turns.js';
import { AssistantController } from './presentation/customer/assistant.controller.js';
import { CustomerMemoryController } from './presentation/customer/customer-memory.controller.js';
import { AgentApiController } from './presentation/agent/agent-api.controller.js';
import { ShippingModule } from '../../sales/shipping/index.js';

/** The only way the shop agent changes the shop: checked, recorded, applied once and taken back when it asks. */
@Module({
  imports: [
    CqrsModule,
    CategoriesModule,
    CheckoutModule,
    EngagementModule,
    IdentityModule,
    InventoryModule,
    LoyaltyModule,
    MarketModule,
    MarketingModule,
    NotificationsModule,
    OrdersModule,
    PricingModule,
    ProductsModule,
    ProfileModule,
    ReturnsModule,
    ShippingModule,
    SequelizeModule.forFeature([
      AgentActionModel,
      AgentApprovalModel,
      AgentSettingModel,
      AgentSettingAuditModel,
      AgentTaskModel,
      CustomerFactModel,
      CustomerTurnModel,
    ]),
  ],
  controllers: [
    AgentApiController,
    AssistantController,
    CustomerMemoryController,
    AdminAgentActionsController,
    AdminAgentServerController,
    AdminAgentSettingsController,
    AdminAgentTasksController,
    AdminAssistantController,
  ],
  providers: [
    { provide: ASSISTANT_ANSWER_REPOSITORY, useClass: SequelizeAssistantAnswerRepository },
    { provide: REFLEX_BOOK, useClass: AgentReflexBook },
    AnswerJournal,
    GetAssistantOverviewHandler,
    ListReflexesHandler,
    SwitchReflexHandler,
    TeachAssistantHandler,
    TellOutcomesHandler,
    {
      provide: GRANT_VERIFIER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) =>
        new JoseGrantVerifier(config.get('AGENT_APPROVAL_SECRET', { infer: true })),
    },
    {
      provide: GRANT_SIGNER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) =>
        new JoseGrantSigner(config.get('AGENT_APPROVAL_SECRET', { infer: true })),
    },
    {
      provide: AGENT_SERVER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) =>
        new HttpAgentServer({
          url: config.get('AGENT_SERVER_URL', { infer: true }),
          actorSecret: config.get('AGENT_ACTOR_SECRET', { infer: true }),
        }),
    },
    { provide: AGENT_ACTION_REPOSITORY, useClass: SequelizeAgentActionRepository },
    { provide: AGENT_SETTINGS_REPOSITORY, useClass: SequelizeAgentSettingsRepository },
    { provide: AGENT_TASK_REPOSITORY, useClass: SequelizeAgentTaskRepository },
    { provide: ASSISTANT_SPENDING_REPOSITORY, useClass: SequelizeAssistantSpendingRepository },
    { provide: HIGH_RISK_APPROVAL_REPOSITORY, useClass: SequelizeHighRiskApprovalRepository },
    { provide: SHOP_STATE_READER, useClass: SequelizeShopStateReader },
    { provide: CUSTOMER_MEMORY_REPOSITORY, useClass: SequelizeCustomerMemoryRepository },
    { provide: MEMORY_LEARNER, useClass: AgentMemoryLearner },
    { provide: CUSTOMER_PLANNER, useClass: AgentCustomerPlanner },
    {
      provide: STORE_POLICIES,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) =>
        storePoliciesOf({
          shopUrl: config.get('SHOP_PUBLIC_URL', { infer: true }),
          paymentLinkMinutes: config.get('PAYOS_LINK_MINUTES', { infer: true }),
        }),
    },
    AgentGatewayFacade,
    ActionChecker,
    ActionRecorder,
    ActionUndoer,
    AssistantMeter,
    AssistantTurns,
    CustomerProfileReader,
    CustomerReader,
    HighRiskGate,
    MarketingWriter,
    ProposalDecider,
    PromotionWriter,
    RampGate,
    ReaderGate,
    ReportWriter,
    RunPreparer,
    ShopWriter,
    ThreadReader,
    ToolDecider,
    ApplyAgentRequestHandler,
    RevertAgentActionHandler,
    ChangeAgentSettingHandler,
    ForgetCustomerHandler,
    ForwardToAgentHandler,
    LearnFromCustomersHandler,
    PruneCustomerMemoryHandler,
    SetAgentTaskStatusHandler,
    AnswerCustomerHandler,
    GetAgentSettingsHandler,
    GetCustomerMemoryHandler,
    ListAgentActionsHandler,
    ListAgentTasksHandler,
  ],
  exports: [AgentGatewayFacade],
})
export class AgentGatewayModule {}
