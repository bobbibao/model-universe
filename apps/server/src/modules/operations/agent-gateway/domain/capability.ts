export const AGENT_CAPABILITIES = [
  'promotion',
  'facebook_post',
  'ads_meta',
  'ads_google',
  'ads_tiktok',
  'inventory',
  'ops_tasks',
] as const;
/** What the agent may do; the owner gives each a mode of its own. */
export type AgentCapability = (typeof AGENT_CAPABILITIES)[number];

export const AUTONOMY_MODES = ['off', 'shadow', 'ask', 'auto_low'] as const;
/** `shadow` only proposes, `ask` waits for a person, `auto_low` acts alone inside the low-risk caps. */
export type AutonomyMode = (typeof AUTONOMY_MODES)[number];
