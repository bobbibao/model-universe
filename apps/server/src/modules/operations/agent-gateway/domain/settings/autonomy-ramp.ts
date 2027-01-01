import type { AutonomyModes } from './agent-settings.js';
import { AGENT_CAPABILITIES, type AgentCapability, type AutonomyMode } from './capability.js';

const MIN_OUTCOMES = 10;
const MIN_GOOD_SHARE = 0.6;
export const OUTCOME_DAYS = 90;
export const INCIDENT_DAYS = 30;

/** Customers see what these do, and only these have measured outcomes. */
const GROWTH: readonly AgentCapability[] = ['promotion', 'facebook_post', 'ads_meta', 'ads_google', 'ads_tiktok'];
const LEAVES_SHADOW: readonly AutonomyMode[] = ['ask', 'auto_low'];

/** How a capability did lately. */
export interface ITrackRecord {
  readonly outcomes: number;
  readonly nonNegative: number;
  /** How often the guard had to stop it. */
  readonly incidents: number;
}

const changed = (before: AutonomyModes, after: AutonomyModes): AgentCapability[] =>
  AGENT_CAPABILITIES.filter((capability) => after[capability] !== before[capability]);

/** Growth stays in the shadow until the owner approved the brand guide; nobody can force this. */
export const waitingForBrand = (before: AutonomyModes, after: AutonomyModes): AgentCapability[] =>
  changed(before, after).filter(
    (capability) => GROWTH.includes(capability) && LEAVES_SHADOW.includes(after[capability]),
  );

/** What now shall act alone, and has to have earned it. */
export const toActAlone = (before: AutonomyModes, after: AutonomyModes): AgentCapability[] =>
  changed(before, after).filter((capability) => GROWTH.includes(capability) && after[capability] === 'auto_low');

/** Why a capability may not act alone yet; the owner can overrule this with a reason. */
export const recordProblems = ({ outcomes, nonNegative, incidents }: ITrackRecord): string[] => [
  ...(outcomes < MIN_OUTCOMES
    ? [`${outcomes} measured outcomes in ${OUTCOME_DAYS} days, ${MIN_OUTCOMES} are needed`]
    : nonNegative / outcomes < MIN_GOOD_SHARE
      ? [`${nonNegative} of ${outcomes} outcomes were not negative, ${MIN_GOOD_SHARE * 100}% are needed`]
      : []),
  ...(incidents > 0 ? [`${incidents} incidents in ${INCIDENT_DAYS} days`] : []),
];
