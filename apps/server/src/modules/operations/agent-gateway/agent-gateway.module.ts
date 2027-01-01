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
import { LoyaltyFacade, LoyaltyModule } from '../../customers/loyalty/index.js';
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
import { ForgetCustomerHandler } from './application/assistant/commands/forget-customer/forget-customer.handler.js';
import { DecideProposalHandler } from './application/approvals/commands/decide-proposal/decide-proposal.handler.js';
import { GetProposalHandler } from './application/approvals/queries/get-proposal/get-proposal.handler.js';
import { ListProposalsHandler } from './application/approvals/queries/list-proposals/list-proposals.handler.js';
import { SearchCasesHandler } from './application/approvals/queries/search-cases/search-cases.handler.js';
import { ForwardToAgentHandler } from './application/approvals/commands/forward-to-agent/forward-to-agent.handler.js';
import { LearnFromCustomersHandler } from './application/assistant/commands/learn-from-customers/learn-from-customers.handler.js';
import { PruneCustomerMemoryHandler } from './application/assistant/commands/prune-customer-memory/prune-customer-memory.handler.js';
import { RevertAgentActionHandler } from './application/actions/commands/revert-agent-action/revert-agent-action.handler.js';
import { SetAgentTaskStatusHandler } from './application/actions/commands/set-agent-task-status/set-agent-task-status.handler.js';
import { AGENT_ACTION_REPOSITORY } from './application/actions/ports/agent-action.repository.interface.js';
import { AGENT_SERVER } from './application/approvals/ports/agent-server.interface.js';
import { AGENT_SETTINGS_REPOSITORY } from './application/settings/agent-settings.repository.interface.js';
import { AGENT_TASK_REPOSITORY } from './application/actions/ports/agent-task.repository.interface.js';
import { ASSISTANT_SPENDING_REPOSITORY } from './application/assistant/ports/assistant-spending.repository.interface.js';
import { CUSTOMER_MEMORY_REPOSITORY } from './application/assistant/ports/customer-memory.repository.interface.js';
import { CUSTOMER_PLANNER } from './application/assistant/ports/customer.planner.interface.js';
import { GRANT_SIGNER } from './application/approvals/ports/grant.signer.interface.js';
import { GRANT_VERIFIER } from './application/approvals/ports/grant.verifier.interface.js';
import { HIGH_RISK_APPROVAL_REPOSITORY } from './application/approvals/ports/high-risk-approval.repository.interface.js';
import { MEMORY_LEARNER } from './application/assistant/ports/memory.learner.interface.js';
import { SHOP_STATE_READER } from './application/actions/ports/shop-state.reader.interface.js';
import { AnswerCustomerHandler } from './application/assistant/queries/answer-customer/answer-customer.handler.js';
import { GetCustomerMemoryHandler } from './application/assistant/queries/get-customer-memory/get-customer-memory.handler.js';
import { GetAgentSettingsHandler } from './application/settings/queries/get-agent-settings/get-agent-settings.handler.js';
import { ListAgentActionsHandler } from './application/actions/queries/list-agent-actions/list-agent-actions.handler.js';
import { ListAgentTasksHandler } from './application/actions/queries/list-agent-tasks/list-agent-tasks.handler.js';
import { ActionChecker } from './application/actions/services/action.checker.js';
import { ActionRecorder } from './application/actions/services/action.recorder.js';
import { ActionUndoer } from './application/actions/services/action.undoer.js';
import { AssistantMeter } from './application/assistant/services/assistant.meter.js';
import { CustomerProfileReader } from './application/assistant/services/customer-profile.reader.js';
import { CustomerReader, STORE_POLICIES } from './application/assistant/services/customer.reader.js';
import { HighRiskGate } from './application/approvals/services/high-risk.gate.js';
import { MarketingWriter } from './application/actions/services/marketing.writer.js';
import { PromotionWriter } from './application/actions/services/promotion.writer.js';
import { ProposalDecider } from './application/approvals/services/proposal.decider.js';
import { RampGate } from './application/settings/ramp.gate.js';
import { ReaderGate } from './application/approvals/services/reader.gate.js';
import { ReportWriter } from './application/actions/services/report.writer.js';
import { RunPreparer } from './application/approvals/services/run.preparer.js';
import { ShopWriter } from './application/actions/services/shop.writer.js';
import { ThreadReader } from './application/approvals/services/thread.reader.js';
import { ToolDecider } from './application/approvals/services/tool.decider.js';
import { AgentCustomerPlanner } from './infrastructure/agent-server/agent-customer.planner.js';
import { AgentMemoryLearner } from './infrastructure/agent-server/agent-memory.learner.js';
import { AgentServer } from './infrastructure/agent-server/agent.server.js';
import { GrantSigner } from './infrastructure/grant.signer.js';
import { GrantVerifier } from './infrastructure/grant.verifier.js';
import { AgentActionModel } from './infrastructure/persistence/actions/agent-action.model.js';
import { AgentApprovalModel } from './infrastructure/persistence/agent-approval.model.js';
import { AgentSettingAuditModel } from './infrastructure/persistence/settings/agent-setting-audit.model.js';
import { AgentSettingModel } from './infrastructure/persistence/settings/agent-setting.model.js';
import { AgentTaskModel } from './infrastructure/persistence/actions/agent-task.model.js';
import { CustomerFactModel } from './infrastructure/persistence/assistant/customer-fact.model.js';
import { CustomerTurnModel } from './infrastructure/persistence/assistant/customer-turn.model.js';
import { AgentActionRepository } from './infrastructure/persistence/actions/agent-action.repository.js';
import { AgentSettingsRepository } from './infrastructure/persistence/settings/agent-settings.repository.js';
import { AgentTaskRepository } from './infrastructure/persistence/actions/agent-task.repository.js';
import { AssistantSpendingRepository } from './infrastructure/persistence/assistant/assistant-spending.repository.js';
import { CustomerMemoryRepository } from './infrastructure/persistence/assistant/customer-memory.repository.js';
import { HighRiskApprovalRepository } from './infrastructure/persistence/high-risk-approval.repository.js';
import { ShopStateReader } from './infrastructure/persistence/actions/shop-state.reader.js';
import { AdminAgentActionsController } from './presentation/admin/admin-agent-actions.controller.js';
import { AdminAgentCasesController } from './presentation/admin/admin-agent-cases.controller.js';
import { AdminAgentProposalsController } from './presentation/admin/admin-agent-proposals.controller.js';
import { AdminAgentServerController } from './presentation/admin/admin-agent-server.controller.js';
import { AdminAgentSettingsController } from './presentation/admin/admin-agent-settings.controller.js';
import { AdminAgentTasksController } from './presentation/admin/admin-agent-tasks.controller.js';
import { SwitchReflexHandler } from './application/assistant/commands/switch-reflex/switch-reflex.handler.js';
import { TeachAssistantHandler } from './application/assistant/commands/teach-assistant/teach-assistant.handler.js';
import { TellOutcomesHandler } from './application/assistant/commands/tell-outcomes/tell-outcomes.handler.js';
import { ASSISTANT_ANSWER_REPOSITORY } from './application/assistant/ports/assistant-answer.repository.interface.js';
import { REFLEX_BOOK } from './application/assistant/ports/reflex-book.interface.js';
import { GetAssistantOverviewHandler } from './application/assistant/queries/get-assistant-overview/get-assistant-overview.handler.js';
import { ListReflexesHandler } from './application/assistant/queries/list-reflexes/list-reflexes.handler.js';
import { AnswerJournal } from './application/assistant/services/answer.journal.js';
import { AgentReflexBook } from './infrastructure/agent-server/agent-reflex.book.js';
import { AssistantAnswerRepository } from './infrastructure/persistence/assistant/assistant-answer.repository.js';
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
    AdminAgentCasesController,
    AdminAgentProposalsController,
    AdminAgentServerController,
    AdminAgentSettingsController,
    AdminAgentTasksController,
    AdminAssistantController,
  ],
  providers: [
    { provide: ASSISTANT_ANSWER_REPOSITORY, useClass: AssistantAnswerRepository },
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
        new GrantVerifier(config.get('AGENT_APPROVAL_SECRET', { infer: true })),
    },
    {
      provide: GRANT_SIGNER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) =>
        new GrantSigner(config.get('AGENT_APPROVAL_SECRET', { infer: true })),
    },
    {
      provide: AGENT_SERVER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) =>
        new AgentServer({
          url: config.get('AGENT_SERVER_URL', { infer: true }),
          actorSecret: config.get('AGENT_ACTOR_SECRET', { infer: true }),
        }),
    },
    { provide: AGENT_ACTION_REPOSITORY, useClass: AgentActionRepository },
    { provide: AGENT_SETTINGS_REPOSITORY, useClass: AgentSettingsRepository },
    { provide: AGENT_TASK_REPOSITORY, useClass: AgentTaskRepository },
    { provide: ASSISTANT_SPENDING_REPOSITORY, useClass: AssistantSpendingRepository },
    { provide: HIGH_RISK_APPROVAL_REPOSITORY, useClass: HighRiskApprovalRepository },
    { provide: SHOP_STATE_READER, useClass: ShopStateReader },
    { provide: CUSTOMER_MEMORY_REPOSITORY, useClass: CustomerMemoryRepository },
    { provide: MEMORY_LEARNER, useClass: AgentMemoryLearner },
    { provide: CUSTOMER_PLANNER, useClass: AgentCustomerPlanner },
    {
      provide: STORE_POLICIES,
      inject: [ConfigService, LoyaltyFacade],
      useFactory: (config: ConfigService<Env, true>, loyalty: LoyaltyFacade) => async () =>
        storePoliciesOf({
          shopUrl: config.get('SHOP_PUBLIC_URL', { infer: true }),
          paymentLinkMinutes: config.get('PAYOS_LINK_MINUTES', { infer: true }),
          freeShipping: await loyalty.listFreeShipping(),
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
    DecideProposalHandler,
    ForwardToAgentHandler,
    GetProposalHandler,
    ListProposalsHandler,
    SearchCasesHandler,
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
