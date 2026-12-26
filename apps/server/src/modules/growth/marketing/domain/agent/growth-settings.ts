import type { AutonomyMode, GrowthCapability } from '../shared/capability.js';

/** The owner's limits for marketing. */
export interface IGrowthSettings {
  /** The kill switch: off, the agent only does what protects the shop. */
  readonly isAgentEnabled: boolean;
  readonly perCampaignCapVnd: number;
  readonly perDayCapVnd: number;
  readonly modes: Readonly<Record<GrowthCapability, AutonomyMode>>;
}
