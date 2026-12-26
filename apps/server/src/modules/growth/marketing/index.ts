export type {
  IAgentWriteRecord,
  IRecordedWrite,
} from './application/agent/commands/apply-agent-write/apply-agent-write.command.js';
export type { AgentUndo, AgentWrite as AgentMarketingWrite } from './domain/agent/agent-write.js';
export type { IWriteRefusal } from './domain/agent/agent-write.policy.js';
export type { IMeasuredOutcome } from './domain/campaigns/outcome.js';
export { MarketingFacade } from './marketing.facade.js';
export { MarketingModule } from './marketing.module.js';
export {
  AGENT_MARKETING_ROUTES,
  type AgentMarketingRoute,
  agentOutcomeSchema,
} from './presentation/agent/agent-write.schema.js';
