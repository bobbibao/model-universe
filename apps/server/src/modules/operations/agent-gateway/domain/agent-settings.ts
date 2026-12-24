import type { AgentCapability, AutonomyMode } from './capability.js';

export type AutonomyModes = Readonly<Record<AgentCapability, AutonomyMode>>;

/** What the owner decided for the agent, as far as the gateway needs it. */
export interface IAgentSettings {
  /** The kill switch: off stops every write that is not protective. */
  readonly isAgentEnabled: boolean;
  readonly modes: AutonomyModes;
  readonly marginFloorPercent: number;
}

/** Until the owner saves something else; packages/contracts/test-vectors/agent-settings.json pins them. */
export const DEFAULT_AGENT_SETTINGS: IAgentSettings = {
  isAgentEnabled: true,
  modes: {
    promotion: 'ask',
    facebook_post: 'shadow',
    ads_meta: 'shadow',
    ads_google: 'shadow',
    ads_tiktok: 'shadow',
    inventory: 'ask',
    ops_tasks: 'ask',
  },
  marginFloorPercent: 15,
};
