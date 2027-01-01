import type { AgentCapability, AutonomyMode } from './capability.js';

export type AutonomyModes = Readonly<Record<AgentCapability, AutonomyMode>>;

/** What the owner decided for the agent, as far as the gateway needs it for a write. */
export interface IAgentSettings {
  /** The kill switch: off stops every write that is not protective. */
  readonly isAgentEnabled: boolean;
  readonly modes: AutonomyModes;
  readonly marginFloorPercent: number;
}
